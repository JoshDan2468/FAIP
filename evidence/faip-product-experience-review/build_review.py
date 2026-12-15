from pathlib import Path
import re,json,math
from PIL import Image
from reportlab.pdfgen import canvas
from reportlab.lib.utils import ImageReader
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import Paragraph
from xml.sax.saxutils import escape
R=Path(__file__).parent
# Descriptions report observed behavior, not backend implementation claims.
data='''
01|Public landing|Anonymous|Marketing and entry to registration/login. Create account opens /signup; sign in opens /login. Section links navigate within the landing page. Entry CTA tested successfully; gallery controls not exhaustively tested.
02|Registration|Anonymous|Name, email, password, confirmation and privacy consent. Register created the disposable account and opened email verification. Privacy consent is required although the linked policy is pending approval.
03|Email verification|Unverified account|Enter code, verify, resend after cooldown, return to registration or sign in. Correct code from the fixture email catcher verified the account and returned to /login. Resend was not tested.
04|Login|Verified individual|Email/password sign-in succeeded and led to /onboarding for the fresh account. Recovery opens /forgot-password; verification and signup links provide alternate entry points.
05|Professional onboarding|New individual|Step 1 of 2 collects title, discipline, country and intended use. Continue saved the profile and displayed workspace choice at the same onboarding route. Save draft/sign out were not tested.
06|Workspace selection|New individual|Step 2 offers personal, company or invitation-based joining. Personal choice opened a workspace-name form. Company choice tested separately. Join choice not exercised with a valid invitation.
07|Personal workspace creation|New individual|Workspace name is prefilled. Create workspace succeeded and opened the personal workspace overview. Workspace choices returns to the preceding choice.
08|First individual dashboard|Personal owner|Workspace creation succeeded, but overview displays Engineering overview unavailable. Try again was exercised; overview remained unavailable. Sidebar destinations remained usable.
09|Projects empty state|Personal owner|No projects yet. New project opens the project form. Empty state is factual for this newly created workspace.
10|Project creation|Personal owner|Enter name, status and description. Create project succeeded and opened the saved project editor with revision 1. Back to list returns to Projects.
11|Saved project|Personal owner|Save project edits the record; Add asset opens asset creation with this project selected (tested). Copy ID and revision history are offered. Delete was not exercised. Project copy refers to organisation/team even in a personal workspace.
12|Pipeline asset creation|Personal owner|Identification, material, geometry and design fields have explicit units. Create asset saved the synthetic review flowline successfully. Project is fixed when arriving through Add asset.
13|Saved asset configuration|Personal owner|Saved revision 1 with supplied dimensions. Save asset, project reassignment, revision history and delete are offered. Operating scenarios opens this asset's draft workflow (tested). Creator/updater display raw user UUIDs here.
14|Operating scenarios empty|Personal owner|New scenario draft / Start a draft open engineering entry. This workflow is nested beneath Pipeline assets rather than exposed as its own sidebar destination.
15|Guided engineering entry|Personal owner|Guided groups expose raw model inputs and optional source notes. View all inputs opens the full table (tested). Save draft permits incomplete input; readiness is a separate tab. No model execution occurs.
16|All engineering inputs|Personal owner|18 fields are shown with raw identifiers, type checks and unresolved units. A two-value draft was saved successfully. Long table requires substantial scrolling; scientific ranges and conversions are unavailable.
17|Saved scenario readiness|Personal owner|Saved draft shows blocked readiness, missing values, 18 unresolved definitions and 18 unapproved ranges. Edit draft resumes inputs; Draft list returns to scenarios. Create from this scenario opens a copy form, not an assessment (tested).
18|Scenario duplication|Personal owner|Create from this scenario copied name, values and lineage text into a new draft form. Cancel tested; this copy was not saved. Label can be confused with starting an assessment.
19|Assessment preparation empty|Personal owner|Project, asset and scenario must be reselected using dependent selectors. History is empty and Prepare is disabled until required input/provenance is supplied. No prediction results are shown.
20|Assessment of partial draft|Personal owner|Selected project, asset and revision 1 scenario. Record links return to source editors. Review PDF action offered; snapshot preparation disabled. Comparison asks for a second scenario. Prediction execution explicitly unavailable.
21|Pipeline explorer|Personal owner|Saved dimensions and a rendered interactive schematic are visible. Asset selector and Open asset record connect to stored assets. Cross-section and hydrate illustration mode switches were tested. Camera/section controls offered, not fully exercised.
22|Explorer cross-section|Personal owner|Cross-section mode selected successfully. The view is a display schematic, not surveyed geometry or saved segment topology. Reset camera and section controls remain available.
23|Explorer hydrate illustration|Personal owner|Hydrate illustration mode selected successfully. It is illustrative and does not constitute a prediction result. External view / Cross-section return to other visualization modes.
24|Reports empty|Personal owner|No assessment reports yet. Refresh offered. Copy instructs user to prepare a scenario snapshot; prediction reports are unavailable. No direct create-assessment CTA is shown in this empty state.
25|Personal subscription and billing|Personal owner|No plan configured. Plan and seat configuration can be saved, but this was not changed. Compare plans opens /plans (tested). Checkout disabled; sandbox checkout unavailable due to missing configuration and MFA. No live payments tested.
26|Plan comparison|Signed-in individual|Free, Professional Team and Enterprise comparison loads. No purchase actions; Your workspaces returns to /app. Paid prices are not configured here; plan selection cannot unlock predictions.
27|Professional profile|Individual|Previously saved professional values reload. Save profile offered; optional experience/employer/membership fields are present. This standalone screen has no visible workspace return link in the captured action tree.
28|Account security|Individual|Settings leads to /security. Current password and Set up authenticator are offered; reauthentication and workspace return links present. MFA enrollment was not performed. No fabricated MFA success state.
29|Platform administration blocker|Individual without operator grant|/admin displays Platform access unavailable. Operator grant, fresh sign-in and recent server-verified MFA are required. Links lead to MFA, login and workspaces. No privileges were provisioned or restrictions bypassed.
30|Workspace chooser|Individual|Existing personal workspace listed. Selecting it opens its overview; Create organisation opens an additional company workspace form. No sign-out action appeared in the captured accessibility tree; a header chevron is visually present.
31|Company registration alias|Anonymous|Opening /register-company redirected to /signup. The same person-account form was used to register a second test user; verification and professional profile followed the same flow as individual registration.
32|Company workspace creation|New company owner|Company name, country, industry and size required. Create workspace succeeded and opened company overview. This is workspace setup after personal professional onboarding, not a second user registration.
33|First company dashboard|Company owner|Company workspace created, with Team and Organisation settings added to sidebar. Overview displays the same Engineering overview unavailable blocker as personal workspace.
34|Team management|Company owner|Member table, invite, leave, role changes, removal and transfer ownership offered. Invite member opens a dialog (tested). Role mutation/removal/transfer and message sending were not exercised. Only current owner exists.
35|Team invitation dialog|Company owner|Email, organisation role and Send invitation offered. Close returns to Team (tested). Invitation was not sent; acceptance and actual delivery remain unverified.
36|Organisation settings|Company owner|Editable company identity, country, industry, size, website and business/domain details. Save changes was clicked with a disposable description; persistence was not rechecked, so save outcome is unverified. Self-declared/unverified company status is explicit.
37|Returning company entry|Returning company owner|After clearing browser cookies and signing in normally, /app lists existing company workspace. No repeated professional onboarding. Selecting workspace opens its overview.
38|Returning company dashboard|Returning company owner|Returning to the same company still displays Engineering overview unavailable. Sidebar remains accessible. This is an actual failed overview, not an invented populated dashboard.
39|Company projects|Company owner|New company has no projects. New project offered. Creation already tested in personal owner journey; company-specific creation was not repeated.
40|Company assets empty|Company owner|Create a project first explains prerequisite; New asset disabled; Open Projects link provides next step. This is a connected empty state rather than a broken asset form.
41|Company assessments empty|Company owner|Dependent selectors cannot progress without project/asset/scenario records. Preparation and history area present; execution remains disabled. No company prediction exists.
42|Company explorer empty|Company owner|No pipeline assets in this workspace. Explorer cannot show a company asset until one is created. Personal asset schematic was exercised separately.
43|Company reports empty|Company owner|No assessment reports yet. Refresh offered; explanation directs user to prepare a saved scenario snapshot. Prediction reports unavailable.
44|Company billing|Company owner|No plan configured; same plan/seat and unavailable live/sandbox payment controls as personal workspace. Configuration was inspected only. No charges or subscription activation performed.
45|Returning individual entry|Returning individual owner|Normal login after clearing cookies lands on /app and lists the existing personal workspace. Professional onboarding does not repeat. Existing engineering records remain available.
46|Returning individual dashboard|Returning individual owner|Personal overview still unavailable on returning visit, despite saved project, asset and scenario. Sidebar routes continue to load.
47|Complete inputs, prediction blocked|Personal owner|All 18 synthetic values saved as scenario revision 2. Readiness reports no missing fields or invalid types, yet all 18 units/definitions and scientific ranges remain unresolved. No prediction execution is offered.
48|Preparation provenance blocker|Personal owner|Revision 2 selected in Assessments. Prepare remains disabled because every field requires a source note. Input editor had called notes optional. This is a concrete handoff inconsistency between drafting and assessment preparation.
49|Preparation with provenance|Personal owner|Added explicitly synthetic, non-measured source notes to all 18 fields; saved revision 3 and reselected it. Prepare assessment snapshot became enabled. Scientific execution remained blocked.
50|Assessment history populated|Personal owner|Prepare snapshot succeeded. History now lists revision 3 as Awaiting Scientific Authorization with immutable inputs/provenance. Record can be selected and source scenario reopened. It is not a prediction result.
51|Report generation offered|Personal owner|Reports lists the saved snapshot and Download review PDF. Two automated download attempts were canceled; no file was verified. Report export success is unverified, with a browser-capture limitation recorded. No prediction report exists.
52|Additional company workspace|Individual with personal workspace|Create organisation opens /app/organisations/new with company setup form. This permits adding a company after personal onboarding; the form was inspected but not submitted.
53|Public pricing access blocker|Anonymous|Opening /plans while signed out redirected to /login. No public pricing comparison is accessible through this route. Authenticated plan comparison is captured separately.
54|Password recovery|Anonymous|Email and Send recovery link offered; Back to sign in returns to login. No recovery email was requested, so delivery and successful reset are unverified.
55|Reset without token|Anonymous|/reset-password without a valid token shows This link is invalid. Request a new link. No password reset was attempted; token restriction preserved.
56|Invitation without token|Anonymous|/accept-invitation without an invitation shows unavailable and asks for the original email link/new invitation. Try again offered. No membership granted and no bypass attempted.
57|Privacy policy placeholder|Anonymous|Policy says it is pending approval and advises waiting before registering outside testing. Return to registration offered. This conflicts with mandatory policy agreement on signup for real users.
58|Second-factor challenge|Anonymous|Authenticator code and recovery-code alternative offered. No valid challenge or authenticator supplied; completion not tested. Page states challenge alone grants no access.
59|Anonymous protected workspace|Anonymous|Opening /app without cookies redirects to /login. Authentication boundary observed; no protected workspace contents exposed.
'''
rows={}
for line in data.strip().splitlines():
 n,title,role,desc=line.split('|',3);rows[n]=(title,role,desc)
order=['01','53','26','02','03','04','05','06','07','08','45','46','09','10','11','12','13','14','15','16','17','18','47','19','20','48','49','50','24','51','21','22','23','25','27','28','30','31','32','33','37','38','39','40','41','42','43','34','35','36','44','52','54','55','56','57','58','59','29']
summary=[
('Scope and evidence','Existing application inspected through agent-browser at 1440 x 1000. Real registration, local email-code verification and normal login were used. The existing npm run dev:demo fixture creates an isolated temporary PostgreSQL cluster and mail catcher; no persistent database was used. Internal model-demo mode was not enabled. All records created during inspection are synthetic. Source code was not intentionally edited; no fixes, commits, pushes or deployments were performed.'),
('Journey outcome','Registration > email code > login > professional profile > workspace choice > workspace creation > overview error > Projects > create project > Add asset > create asset > Operating scenarios > draft inputs > save > Assessments > reselect project/asset/scenario > complete all 18 values and provenance > prepare snapshot > history > Reports. The journey reaches a review-only snapshot awaiting scientific authorization. It does not reach a prediction.'),
('Primary blockers','Both fresh and returning personal/company overviews fail. All 18 model input units/definitions and scientific ranges are unresolved. Complete numeric input does not unlock model execution. A review snapshot can be prepared after every value and provenance note is supplied. Prediction results and prediction reports are unavailable. Internal model demonstration is not exposed in the inspected UI/configuration; no successful demo or results screen was fabricated.'),
('Product friction','Returning users must choose a workspace even when only one exists. Scenario workflow is nested inside an asset, followed by a separate Assessments page requiring the same records to be selected again. Source notes are marked optional in entry but mandatory for snapshot preparation. Create from this scenario means duplicate draft. My profile and account security use standalone screens; profile has no visible workspace return link in the captured action tree. Plan & Usage leads to Plan & seats and test billing. Personal workspace screens use organisation/team terminology and expose seat controls.'),
('Onboarding and empty states','No duplicate person-account selection was observed: /register-company redirects to common signup and the personal/company choice appears at workspace setup. Professional profile precedes this choice. Company setup adds country/industry/size. The company asset empty state usefully links to Projects. Reports empty states describe the prerequisite but show only Refresh rather than a direct preparation action. Both overview error screens prevent useful first-time dashboard guidance.'),
('Commercial, trust and access','Public /plans redirects to login; signed-in comparison has no configured paid prices, while billing shows unapproved sandbox fixtures. Live checkout is disabled and sandbox configuration/MFA is unavailable. Privacy Policy is pending approval despite required signup consent. Admin is inaccessible without an explicit operator grant and recent MFA; this denial was retained. Team invitation form was inspected without sending messages. MFA setup, destructive membership actions and payment mutation were not exercised.'),
('Recording and limitations','journey.webm is a continuous browser recording of the actual inspection: VP8, 1440 x 1000, 5 fps, 455.4 seconds. It includes navigation, input and pauses, not a narrated polished demo. Cookie clearing between normal sign-ins simulates returning sessions. Screenshots are full-page PNGs; long images are split across PDF pages without omitting pixels. Some newly opened pages were captured while client reads were still settling; these are evidence of the captured state, not proof of a permanent loading failure. Links/forms not explicitly tested are marked offered or unverified.'),
('How to read the inventory','Each screen section contains its actual resulting URL, role, purpose/outcome, and available action inventory from its accessibility snapshot. Buttons without an explicit tested outcome in the description were only observed, not certified working. Shared sidebar links navigate to the named workspace route; field edits remain on the current screen until submitted. Raw snapshots preserve exact link destinations and disabled states. Protected/unavailable screens are included as blockers rather than substituted with mock success screens.')]
nav='Shared navigation: Overview -> /app/workspaces/{id}; Projects -> /projects; Pipeline assets -> /assets; Assessments -> /assessments; 3D Asset Explorer -> /explorer; Reports & Exports -> /reports; Team -> /team (company); Organisation settings -> /settings (company). Suffix routes are relative to the current workspace. My profile -> /app/profile; Plan & Usage -> workspace /billing; Settings -> /security; Workspaces -> /app; FAIP home -> /. Collapse sidebar changes the shell in place. Active workspace selector switches workspace. Raw per-screen snapshots include the actual absolute hrefs.'
W,H=842,1191
c=canvas.Canvas(str(R/'faip-product-experience-review.pdf'),pagesize=(W,H)); c.setTitle('FAIP Product Experience Review')
style=ParagraphStyle('p',fontName='Helvetica',fontSize=10.5,leading=15,textColor='#243746',wordWrap='CJK')
pagenum=0
manifest=[]
def footer():
 global pagenum
 pagenum+=1;c.setFont('Helvetica',8);c.setFillColorRGB(.35,.4,.45);c.drawString(36,20,'FAIP | Existing product experience | 24 Nov 2026 | Local disposable inspection');c.drawRightString(W-36,20,str(pagenum))
def heading(text,sub=''):
 c.setFillColorRGB(.025,.12,.18);c.rect(0,H-88,W,88,fill=1,stroke=0);c.setFillColorRGB(.2,.9,.8);c.setFont('Helvetica-Bold',18);c.drawString(36,H-39,text[:86]);c.setFillColorRGB(1,1,1);c.setFont('Helvetica',9);c.drawString(36,H-63,sub[:145])
def para(txt,y,size=None):
 p=Paragraph(escape(txt),style);pw,ph=p.wrap(W-72,H);p.drawOn(c,36,y-ph);return y-ph-14
heading('FAIP - Product Experience Review','Consolidated screenshot evidence and observed user journey')
y=H-112
for title,txt in summary[:4]:
 y=para(title.upper(),y);y=para(txt,y)
footer();c.showPage();heading('Coverage, limitations and navigation')
y=H-112
for title,txt in summary[4:]: y=para(title.upper(),y);y=para(txt,y)
y=para(nav,y);footer();c.showPage()
for n in order:
 imgpath=next((R/'screenshots').glob(n+'-*.png'));stem=imgpath.stem
 title,role,desc=rows[n]
 url=(R/'snapshots'/f'{stem}.url.txt').read_text(encoding='utf-8-sig').strip()
 snap=(R/'snapshots'/f'{stem}.txt').read_text(encoding='utf-8-sig')
 controls=[]
 for line in snap.splitlines():
  m=re.search(r'- (button|link|textbox|combobox|spinbutton|checkbox) "([^"]*)"',line)
  if m:
   label=m.group(2);kind=m.group(1);state=' [disabled]' if 'disabled' in line else ''
   if label not in ['FAIP home','Overview','Projects','Pipeline assets','Assessments','3D Asset Explorer','Reports & Exports','My profile','Plan & Usage','Settings','Workspaces','Team','Organisation settings','Active workspace','Collapse sidebar']:
    controls.append(f'{kind}: {label}{state}')
 heading(title, f'Evidence {n} | Role: {role}')
 y=H-112;y=para('URL: '+url,y);y=para(desc,y);y=para('Available actions and entry controls (observed; outcome qualification above):',y)
 # compact inventories preserve all distinct control labels
 inventory='; '.join(dict.fromkeys(controls))
 y=para(inventory or 'No additional interactive controls captured.',y)
 y=para('Destination notes: links navigate to the named record/page or the shared navigation mapping. Entry fields edit in place; Save/Create submits on this screen unless the description records a subsequent route. Tab, view, retry, copy, comparison and dialog actions update the current screen. Unexercised submissions and destructive actions remain unverified.',y)
 footer();c.showPage()
 im=Image.open(imgpath).convert('RGB');scale=(W-72)/im.width;chunk=int((H-145)/scale)
 for k,top in enumerate(range(0,im.height,chunk)):
  crop=im.crop((0,top,im.width,min(top+chunk,im.height)))
  heading(title,f'Full-page capture {stem}.png | Part {k+1}/{math.ceil(im.height/chunk)} | Pixels {top}-{min(top+chunk,im.height)}')
  dh=crop.height*scale;c.drawImage(ImageReader(crop),36,H-108-dh,width=W-72,height=dh)
  footer();c.showPage()
 manifest.append(dict(evidence=n,title=title,role=role,url=url,description=desc,actions=controls,screenshot=str(imgpath.relative_to(R)),snapshot=str((R/'snapshots'/f'{stem}.txt').relative_to(R))))
heading('Reference flow versus observed application','User-supplied diagram is design context, not evidence of working functionality')
y=H-112
comparisons=[
('Entry and account type','Diagram places account-type selection before registration. Actual app registers one person first, verifies email, logs in, collects professional profile, then selects a personal or company workspace. /register-company aliases /signup. This ordering differs from the diagram; it is not duplicate registration.'),
('Dashboard and core prediction','Diagram shows a useful dashboard and Start New Prediction entry. Actual personal/company overviews fail to load. The reachable path starts from Projects, then asset configuration and nested scenarios. Assessment preparation requires reselecting records. No working Run Model or View Results was observed.'),
('Inputs, validation and results','Diagram promises engineering units, validation, risk, blockage, profiles and recommendations. Actual entry uses 18 raw model fields with unresolved units/definitions/ranges. Type completeness and provenance permit a review snapshot only. The persisted status is Awaiting Scientific Authorization, not a prediction.'),
('Reports, explorer and scenarios','Explorer renders a schematic from saved dimensions; it is not a surveyed route or predicted operating profile. Scenario drafting and duplication work. Comparison is offered but was not exercised with two saved scenarios. Reports lists snapshots; PDF download was canceled in automation and remains unverified. No result-bearing report was produced.'),
('Account, billing, team and admin','Profile and MFA setup screens exist. Notification/unit-preference screens and an authenticated password-change control were not found in the inspected navigation. Password recovery exists. Team invitation/role controls are offered. Live payments, receipts and billing history are unavailable; sandbox controls are gated. Admin access is blocked for the tested owner role; admin internals cannot be judged from this inspection.'),
('Other diagram promises and scope','Voice-to-input/smart validation and populated prediction history were not reachable in the inspected journey. Internal model demonstration was not exposed in the standard disposable configuration. Logout was not exercised: cookie clearing was used between test accounts and is not evidence that logout works. The diagram does not authorize new implementation, payments, messages or security bypasses.')]
for t,d in comparisons:
 y=para(t.upper(),y);y=para(d,y)
footer();c.showPage()
heading('User-supplied intended user flow','REFERENCE ONLY - not an application screenshot')
im=Image.open('C:/Users/Daniel Joshua/Downloads/FAIP Predictive App User Flow.png').convert('RGB')
sc=min((W-72)/im.width,(H-155)/im.height)
c.drawImage(ImageReader(im),36,H-108-im.height*sc,width=im.width*sc,height=im.height*sc)
footer();c.showPage()
c.save()
(R/'screen-inventory.json').write_text(json.dumps(manifest,indent=2),encoding='utf-8')
text='# FAIP product experience inspection\n\n'
for t,d in summary:text+='## '+t+'\n\n'+d+'\n\n'
text+='## Shared navigation\n\n'+nav+'\n\n'
for m in manifest:text+=f"## {m['evidence']} - {m['title']}\n\nRole: {m['role']}\n\nURL: {m['url']}\n\n{m['description']}\n\nActions: {'; '.join(m['actions'])}\n\n"
(R/'review.md').write_text(text,encoding='utf-8')
print('PDF pages:',pagenum,'screens:',len(manifest))
