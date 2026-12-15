import { describe,it,expect,vi,afterEach } from 'vitest';
import { createHmac } from 'node:crypto';
import { validateServerEnv } from '../config/env.js';
import { createPaddleAdapter,assertCatalogPrice } from '../modules/subscriptions/provider.js';
const source={NODE_ENV:'test',DATABASE_URL:'postgres://app:password@localhost/faip_test',BILLING_ENABLED:'true',PADDLE_API_KEY:'pdl_sdbx_apikey_test_fixture',PADDLE_CLIENT_TOKEN:'test_fixture',PADDLE_MONTHLY_PRICE_ID:'pri_'+'a'.repeat(26),PADDLE_ANNUAL_PRICE_ID:'pri_'+'b'.repeat(26),PADDLE_WEBHOOK_SECRET:'fixture-secret-'.repeat(4),BILLING_DATABASE_URL:'postgres://billing:password@localhost/faip_test'};
describe('Paddle sandbox isolation and maintained signature verification',()=>{
  afterEach(()=>vi.unstubAllGlobals());
  it('rejects missing config, live environments, keys and endpoints',()=>{
    for(const extra of [{PADDLE_API_KEY:undefined},{PADDLE_ENVIRONMENT:'production'},{PADDLE_API_URL:'https://api.paddle.com'},{PADDLE_API_KEY:'pdl_live_apikey_secret'},{PADDLE_CLIENT_TOKEN:'live_secret'},{BILLING_DATABASE_URL:source.DATABASE_URL},{PADDLE_ANNUAL_PRICE_ID:source.PADDLE_MONTHLY_PRICE_ID}])expect(()=>validateServerEnv({...source,...extra})).toThrow();
    expect(validateServerEnv({DATABASE_URL:source.DATABASE_URL}).BILLING_ENABLED).toBe(false);
  });
  it('verifies signed exact bytes and rejects tampering, old and future timestamps',async()=>{
    const env=validateServerEnv(source),adapter=createPaddleAdapter(env);
    const body=Buffer.from(JSON.stringify({event_id:'evt_'+'a'.repeat(26),event_type:'transaction.completed',occurred_at:new Date().toISOString(),data:{id:'txn_'+'a'.repeat(26)}}));
    const sign=(stamp:number)=>`ts=${stamp};h1=${createHmac('sha256',env.PADDLE_WEBHOOK_SECRET!).update(`${stamp}:${body.toString()}`).digest('hex')}`;
    expect((await adapter.verify(body,sign(Math.floor(Date.now()/1000)))).id).toMatch(/^evt_/);
    await expect(adapter.verify(Buffer.from(body.toString()+' '),sign(Math.floor(Date.now()/1000)))).rejects.toThrow();
    for(const stamp of [0,Math.floor(Date.now()/1000)+100])await expect(adapter.verify(body,sign(stamp))).rejects.toThrow();
    await expect(adapter.verify(body,'invalid')).rejects.toThrow();
  });
  it('pins exact approved USD tax-exclusive fixtures, no trial or overrides',()=>{
    const price={id:source.PADDLE_MONTHLY_PRICE_ID,status:'active',taxMode:'external',unitPrice:{amount:'2000',currencyCode:'USD'},billingCycle:{interval:'month',frequency:1},trialPeriod:null,unitPriceOverrides:[],quantity:{minimum:2,maximum:100000}} as Parameters<typeof assertCatalogPrice>[0];
    expect(()=>assertCatalogPrice(price,price.id,'month')).not.toThrow();
    expect(()=>assertCatalogPrice({...price,unitPrice:{...price.unitPrice,amount:'1'}},price.id,'month')).toThrow();
    expect(()=>assertCatalogPrice(price,price.id,'year')).toThrow();
  });
  it('uses the maintained SDK sandbox endpoint and server price/quantity only',async()=>{
    const requests:Array<{url:string;body:unknown}>=[];
    const price=(id:string)=>({id,status:'active',tax_mode:'external',unit_price:{amount:id===source.PADDLE_MONTHLY_PRICE_ID?'2000':'20000',currency_code:'USD'},billing_cycle:{interval:id===source.PADDLE_MONTHLY_PRICE_ID?'month':'year',frequency:1},trial_period:null,unit_price_overrides:[],quantity:{minimum:2,maximum:100000}});
    vi.stubGlobal('fetch',vi.fn(async(url:string,init:RequestInit)=>{
      requests.push({url,body:init.body?JSON.parse(String(init.body)):null});
      if(url.includes('/prices/'))return Response.json({data:price(new URL(url).pathname.split('/').at(-1)!)});
      return Response.json({data:{id:'txn_'+'a'.repeat(26),status:'draft',items:[],payments:[]}});
    }));
    const adapter=createPaddleAdapter(validateServerEnv(source)),id=crypto.randomUUID();
    await expect(adapter.execute({id,kind:'checkout',seats:2,interval:'month',subscriptionId:null})).resolves.toEqual({transactionId:'txn_'+'a'.repeat(26)});
    expect(requests.every(r=>new URL(r.url).origin==='https://sandbox-api.paddle.com')).toBe(true);
    expect(requests.at(-1)?.body).toEqual({items:[{price_id:source.PADDLE_MONTHLY_PRICE_ID,quantity:2}],currency_code:'USD',collection_mode:'automatic',custom_data:{faipOperationId:id}});
    await adapter.execute({id:crypto.randomUUID(),kind:'checkout',seats:2,interval:'year',subscriptionId:null});
    expect(requests.at(-1)?.body).toMatchObject({items:[{price_id:source.PADDLE_ANNUAL_PRICE_ID,quantity:2}]});
  });
  it('reads provider totals and adjustments without accepting credits or an unknown price',async()=>{
    const id='txn_'+'a'.repeat(26),sub='sub_'+'a'.repeat(26);
    const p={id:source.PADDLE_MONTHLY_PRICE_ID,status:'active',tax_mode:'external',unit_price:{amount:'2000',currency_code:'USD'},billing_cycle:{interval:'month',frequency:1},quantity:{minimum:2,maximum:100000}};
    const totals={subtotal:'4000',tax:'400',total:'4400',discount:'0',credit:'0',balance:'0'};
    const response={id,status:'completed',customer_id:'ctm_'+'a'.repeat(26),subscription_id:sub,currency_code:'USD',collection_mode:'automatic',origin:'web',items:[{price:p,quantity:2}],payments:[],billing_period:{starts_at:new Date(Date.now()-1000).toISOString(),ends_at:new Date(Date.now()+86400000).toISOString()},details:{totals,tax_rates_used:[],line_items:[]}};
    vi.stubGlobal('fetch',vi.fn(async(url:string)=>url.includes('/adjustments')?Response.json({data:[],meta:{pagination:{has_more:false,next:null}}}):Response.json({data:response})));
    const adapter=createPaddleAdapter(validateServerEnv(source));
    expect(await adapter.payment(id)).toMatchObject({id,subscriptionId:sub,seats:2,total:4400,refunded:0});
    totals.credit='1';await expect(adapter.payment(id)).rejects.toThrow();totals.credit='0';
    p.id='pri_'+'c'.repeat(26);await expect(adapter.payment(id)).rejects.toThrow();
  });
  it('uses correlated provider subscription dates when an initial invoice omits its period',async()=>{
    const starts=new Date(Date.now()-1000).toISOString(),ends=new Date(Date.now()+30*86400000).toISOString();
    const price={id:source.PADDLE_MONTHLY_PRICE_ID,status:'active',tax_mode:'external',unit_price:{amount:'2000',currency_code:'USD'},billing_cycle:{interval:'month',frequency:1},quantity:{minimum:2,maximum:100000}};
    const tx={id:'txn_'+'a'.repeat(26),status:'completed',billed_at:starts,customer_id:'ctm_'+'a'.repeat(26),subscription_id:'sub_'+'a'.repeat(26),currency_code:'USD',collection_mode:'automatic',origin:'web',items:[{price,quantity:2}],payments:[],billing_period:null,details:{totals:{subtotal:'4000',tax:'0',total:'4000',discount:'0',credit:'0',balance:'0'},tax_rates_used:[],line_items:[]}};
    const sub={id:tx.subscription_id,customer_id:tx.customer_id,first_billed_at:starts,current_billing_period:{starts_at:starts,ends_at:ends},billing_cycle:price.billing_cycle,items:[{price,quantity:2,product:{id:'pro_'+'a'.repeat(26)}}]};
    vi.stubGlobal('fetch',vi.fn(async(url:string)=>url.includes('/adjustments')?Response.json({data:[],meta:{pagination:{has_more:false,next:null}}}):Response.json({data:url.includes('/subscriptions/')?sub:tx})));
    const adapter=createPaddleAdapter(validateServerEnv(source));
    expect(await adapter.payment(tx.id)).toMatchObject({periodStart:starts,periodEnd:ends});
    sub.first_billed_at=new Date(Date.now()-31*86400000).toISOString();
    expect(await adapter.payment(tx.id)).toMatchObject({periodStart:null,periodEnd:null});
  });
  it('blocks immediate increases before any provider network request, regardless of consent ceiling',async()=>{
    const fetch=vi.fn();vi.stubGlobal('fetch',fetch);
    const adapter=createPaddleAdapter(validateServerEnv(source));
    for(const maximumChargeMinor of [undefined,0,1100,2000000000]){
      await expect(adapter.execute({id:crypto.randomUUID(),kind:'increase',seats:3,interval:'month',subscriptionId:'sub_'+'a'.repeat(26),maximumChargeMinor})).rejects.toThrow('Immediate seat increases are disabled');
    }
    expect(fetch).not.toHaveBeenCalled();
  });
  it('sums only approved matching refunds once and rejects inconsistent financial evidence',async()=>{
    const id='txn_'+'a'.repeat(26),price={id:source.PADDLE_MONTHLY_PRICE_ID,status:'active',tax_mode:'external',unit_price:{amount:'2000',currency_code:'USD'},billing_cycle:{interval:'month',frequency:1},quantity:{minimum:2,maximum:100000}};
    const tx={id,status:'completed',customer_id:'ctm_'+'a'.repeat(26),subscription_id:'sub_'+'a'.repeat(26),currency_code:'USD',collection_mode:'automatic',origin:'web',items:[{price,quantity:2}],payments:[],billing_period:{starts_at:new Date(Date.now()-1000).toISOString(),ends_at:new Date(Date.now()+86400000).toISOString()},details:{totals:{subtotal:'4000',tax:'0',total:'4000',discount:'0',credit:'0',balance:'0'},tax_rates_used:[],line_items:[]}};
    const adjustment={id:'adj_'+'a'.repeat(26),transaction_id:id,currency_code:'USD',status:'approved',action:'refund',items:[],totals:{total:'100',subtotal:'100',tax:'0'}};
    let adjustments=[adjustment,{...adjustment}, {...adjustment,id:'adj_'+'b'.repeat(26),status:'pending_approval',totals:{...adjustment.totals,total:'4000'}}];
    vi.stubGlobal('fetch',vi.fn(async(url:string)=>url.includes('/adjustments')?Response.json({data:adjustments,meta:{pagination:{has_more:false,next:null}}}):Response.json({data:tx})));
    const adapter=createPaddleAdapter(validateServerEnv(source));
    expect((await adapter.payment(id)).refunded).toBe(100);
    adjustments=[{...adjustment,totals:{...adjustment.totals,total:'4000'}}];expect((await adapter.payment(id)).refunded).toBe(4000);
    adjustments=[{...adjustment,transaction_id:'txn_'+'b'.repeat(26)}];await expect(adapter.payment(id)).rejects.toThrow('identity mismatch');
    adjustments=[adjustment,{...adjustment,totals:{...adjustment.totals,total:'200'}}];await expect(adapter.payment(id)).rejects.toThrow('Conflicting adjustment');
  });

});
