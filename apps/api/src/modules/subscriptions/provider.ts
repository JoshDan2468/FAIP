import { createHash } from "node:crypto";
import { Paddle, Environment, LogLevel, type Price } from "@paddle/paddle-node-sdk";
import { z } from "zod";
import type { ServerEnv } from "../../config/env.js";

export class ImmediateSeatIncreaseDisabled extends Error {
  constructor(){super('Immediate seat increases are disabled until an atomic approved-charge guarantee is available');}
}
export class ProrationConsentRequired extends Error {
  constructor(){super('Proration exceeds the approved limit; review a fresh provider quote and confirm again');}
}
export type Interval = "month"|"year";
export interface BillingCommand { id:string;kind:"checkout"|"increase"|"decrease"|"cancel";seats:number;interval:Interval;subscriptionId:string|null;maximumChargeMinor?:number|null }
export interface VerifiedPayment { id:string;subscriptionId:string;customerId:string;operationId:string|null;status:string;currency:"USD";seats:number;interval:Interval;subtotal:number;tax:number;total:number;refunded:number;periodStart:string|null;periodEnd:string|null }
export interface VerifiedAgreement { id:string;status:string;updatedAt:string;cancelAt:string|null }
export interface BillingAdapter {
  verify(raw:Buffer,signature:string):Promise<{id:string;type:string;resourceId:string;occurredAt:string;digest:string}>;
  checkCatalog():Promise<void>;
  execute(command:BillingCommand):Promise<{transactionId:string|null}>;
  payment(id:string):Promise<VerifiedPayment>;
  agreement(id:string):Promise<VerifiedAgreement>;
  transactionIds(subscriptionId:string):Promise<string[]>;
  adjustmentTransaction(id:string):Promise<string>;
  findCheckout(commandId:string):Promise<string|null>;
  preview(subscriptionId:string,seats:number,interval:Interval):Promise<{currency:'USD';subtotal:number;tax:number;total:number}>;
  recovery(customerId:string,subscriptionId:string):Promise<string>;
  transactionState(id:string):Promise<{status:string;operationId:string|null}>;
}
const ref=(prefix:string)=>z.string().regex(new RegExp(`^${prefix}_[a-z0-9]{26}$`));
const money=(value:unknown)=>{if(typeof value!=="string" || !/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)))throw new Error("Invalid provider money");return Number(value);};
export function assertCatalogPrice(price:Pick<Price,"id"|"status"|"taxMode"|"unitPrice"|"billingCycle"|"trialPeriod"|"unitPriceOverrides"|"quantity">,id:string,interval:Interval) {
  if(price.id!==id||price.status!=="active"||price.taxMode!=="external"||price.unitPrice.currencyCode!=="USD"||price.unitPrice.amount!==(interval==="month"?"2000":"20000")||price.billingCycle?.interval!==interval||price.billingCycle.frequency!==1||price.trialPeriod!==null||price.unitPriceOverrides.length||price.quantity.minimum>2) throw new Error("Sandbox catalog mismatch");
}
export function createPaddleAdapter(env:ServerEnv):BillingAdapter {
  if(!env.BILLING_ENABLED || !env.PADDLE_API_KEY?.startsWith("pdl_sdbx_apikey_") || env.PADDLE_ENVIRONMENT!=="sandbox" || env.NODE_ENV==="production")throw new Error("Sandbox disabled");
  const sdk=new Paddle(env.PADDLE_API_KEY,{environment:Environment.sandbox,logLevel:LogLevel.none});
  const priceId=(interval:Interval)=>interval==="month"?env.PADDLE_MONTHLY_PRICE_ID!:env.PADDLE_ANNUAL_PRICE_ID!;
  const intervalFor=(id:string):Interval=>{if(id===env.PADDLE_MONTHLY_PRICE_ID)return "month";if(id===env.PADDLE_ANNUAL_PRICE_ID)return "year";throw new Error("Unmapped provider price");};
  const checkPrice=(price:Price|null)=>{if(!price)throw new Error("Missing price");const interval=intervalFor(price.id);assertCatalogPrice(price,priceId(interval),interval);return interval;};
  const adapter:BillingAdapter={
    async checkCatalog(){for(const interval of ["month","year"] as const)assertCatalogPrice(await sdk.prices.get(priceId(interval)),priceId(interval),interval);},
    async verify(raw,signature){
      if(!signature || raw.length>131072)throw new Error("Invalid webhook");
      const stamp=signature.match(/(?:^|;)ts=(\d+)(?:;|$)/)?.[1];
      if(!stamp || Math.abs(Date.now()/1000-Number(stamp))>5)throw new Error("Expired signature");
      // Maintained verifier checks raw bytes and signed timestamp before parsing.
      if(!await sdk.webhooks.isSignatureValid(raw.toString("utf8"),env.PADDLE_WEBHOOK_SECRET!,signature))throw new Error("Invalid signature");
      const event=z.object({event_id:ref("evt"),event_type:z.string().regex(/^(transaction|subscription|adjustment)\.[a-z_]+$/),occurred_at:z.string().datetime({offset:true}),data:z.object({id:z.string().regex(/^(txn|sub|adj)_[a-z0-9]{26}$/)})}).parse(JSON.parse(raw.toString("utf8")));
      return {id:event.event_id,type:event.event_type,resourceId:event.data.id,occurredAt:event.occurred_at,digest:createHash("sha256").update(raw).digest("hex")};
    },
    async execute(command){
      if(command.kind==='increase')throw new ImmediateSeatIncreaseDisabled();
      z.string().uuid().parse(command.id);z.number().int().min(2).max(100000).parse(command.seats);z.enum(['month','year']).parse(command.interval);
      await adapter.checkCatalog();
      if(command.kind==="checkout") {
        const tx=await sdk.transactions.create({items:[{priceId:priceId(command.interval),quantity:command.seats}],currencyCode:"USD",collectionMode:"automatic",customData:{faipOperationId:command.id}});
        return {transactionId:ref("txn").parse(tx.id)};
      }
      const id=ref("sub").parse(command.subscriptionId);
      const before=await sdk.subscriptions.get(id);
      if(before.status!=="active" || before.discount || before.items.length!==1 || before.scheduledChange)throw new Error("Agreement not amendable");
      checkPrice(before.items[0]!.price);
      if(command.kind==="cancel") {await sdk.subscriptions.cancel(id,{effectiveFrom:"next_billing_period"});return {transactionId:null};}
      await sdk.subscriptions.update(id,{items:[{priceId:priceId(command.interval),quantity:command.seats}],prorationBillingMode:"do_not_bill",onPaymentFailure:"prevent_change",customData:{...before.customData,faipOperationId:command.id}});
      const after=await sdk.subscriptions.get(id);
      if(after.items.length!==1 || after.items[0]!.quantity!==command.seats)throw new Error("Amendment not confirmed");
      return {transactionId:null};
    },
    async payment(id){
      const tx=await sdk.transactions.get(ref("txn").parse(id));
      if(tx.collectionMode!=="automatic"||tx.currencyCode!=="USD"||tx.discountId||tx.items.length!==1)throw new Error("Unapproved transaction");
      const item=tx.items[0]!,interval=checkPrice(item.price),totals=tx.details?.totals;
      if(!totals)throw new Error("Financial evidence incomplete");
      const subtotal=money(totals.subtotal),tax=money(totals.tax),total=money(totals.total);
      if(money(totals.discount)!==0||money(totals.credit)!==0||total!==subtotal+tax||money(totals.balance)!==0&&tx.status==="completed")throw new Error("Unapproved credits or total");
      if(tx.origin!=="subscription_update" && subtotal!==item.quantity*(interval==="month"?2000:20000))throw new Error("Invoice price mismatch");
      let refunded=0;
      const seenAdjustments=new Map<string,number>();
      for await(const adjustment of sdk.adjustments.list({transactionId:[tx.id],status:["approved"],perPage:200})) {
        if(adjustment.status!=="approved")continue;
        if(adjustment.transactionId!==tx.id||adjustment.currencyCode!=="USD")throw new Error("Adjustment identity mismatch");
        if(adjustment.action==="refund"||adjustment.action==="chargeback"||adjustment.action==="chargeback_warning"){
          const amount=money(adjustment.totals.total),prior=seenAdjustments.get(adjustment.id);
          if(prior!==undefined&&prior!==amount)throw new Error("Conflicting adjustment");
          if(prior===undefined){seenAdjustments.set(adjustment.id,amount);refunded+=amount;}
        }
      }
      if(!Number.isSafeInteger(refunded)||refunded>total)throw new Error("Invalid adjusted total");
      let period=tx.billingPeriod??item.proration?.billingPeriod??null;
      if(!period && tx.status==='completed' && tx.subscriptionId && tx.billedAt) {
        const sub=await sdk.subscriptions.get(tx.subscriptionId),candidate=sub.currentBillingPeriod;
        // Initial transactions may omit billing_period. Use only correlated provider dates,
        // never date arithmetic or a later renewal's current period.
        if(candidate && sub.customerId===tx.customerId && sub.items.length===1 && sub.items[0]!.price.id===item.price!.id && sub.items[0]!.quantity===item.quantity && sub.firstBilledAt && Date.parse(sub.firstBilledAt)===Date.parse(candidate.startsAt) && Math.abs(Date.parse(tx.billedAt)-Date.parse(candidate.startsAt))<=60000)period=candidate;
      }
      return {id:tx.id,subscriptionId:ref("sub").parse(tx.subscriptionId),customerId:ref("ctm").parse(tx.customerId),operationId:z.string().uuid().nullable().parse(tx.customData?.["faipOperationId"]??null),status:tx.status,currency:"USD",seats:z.number().int().min(2).max(100000).parse(item.quantity),interval,subtotal,tax,total,refunded,periodStart:period?.startsAt??null,periodEnd:period?.endsAt??null};
    },
    async agreement(id){const sub=await sdk.subscriptions.get(ref("sub").parse(id));if(sub.currencyCode!=="USD"||sub.discount||sub.items.length!==1)throw new Error("Unapproved agreement");checkPrice(sub.items[0]!.price);return {id:sub.id,status:sub.status,updatedAt:sub.updatedAt,cancelAt:sub.scheduledChange?.action==="cancel"?sub.scheduledChange.effectiveAt:null};},
    async transactionIds(id){const ids:string[]=[];for await(const tx of sdk.transactions.list({subscriptionId:[ref("sub").parse(id)],perPage:200,orderBy:"created_at[DESC]"})){ids.push(tx.id);if(ids.length>=200)break;}return ids;},
    async adjustmentTransaction(id){const [adjustment]=await sdk.adjustments.list({id:[ref("adj").parse(id)]}).next();if(!adjustment)throw new Error("Adjustment unavailable");return adjustment.transactionId;},
    async findCheckout(commandId){let seen=0;for await(const tx of sdk.transactions.list({perPage:200,orderBy:"created_at[DESC]"})){if(tx.origin==='api'&&tx.customData?.["faipOperationId"]===commandId)return tx.id;if(++seen>=1000)break;}return null;},
    async preview(id,seats,interval){
      await adapter.checkCatalog();
      const preview=await sdk.subscriptions.previewUpdate(ref('sub').parse(id),{items:[{priceId:priceId(interval),quantity:seats}],prorationBillingMode:'prorated_immediately',onPaymentFailure:'prevent_change'});
      const t=preview.immediateTransaction?.details.totals;
      if(!t||t.currencyCode!=='USD'||money(t.discount)!==0||money(t.credit)!==0)throw new Error('Preview unavailable');
      return {currency:'USD',subtotal:money(t.subtotal),tax:money(t.tax),total:money(t.total)};
    },
    async recovery(customerId,subscriptionId){const session=await sdk.customerPortalSessions.create(ref('ctm').parse(customerId),[ref('sub').parse(subscriptionId)]);return session.urls.general.overview;},
    async transactionState(id){const tx=await sdk.transactions.get(ref('txn').parse(id));if(tx.customData?.['faipOperationId']&&tx.origin==='web')throw new Error('Browser-created transaction cannot fulfil a server order');return {status:tx.status,operationId:z.string().uuid().nullable().parse(tx.customData?.['faipOperationId']??null)};},
  };return adapter;
}
