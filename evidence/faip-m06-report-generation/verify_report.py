import json, math, os, re, sys
from pathlib import Path
sys.path.insert(0, str(Path(os.environ['TEMP'])/'faip-pdf-review-tools'))
from pypdf import PdfReader

root=Path(__file__).resolve().parent
before=json.loads((root/'assessment-before-export.json').read_text(encoding='utf-8-sig'))
after=json.loads((root/'assessment-after-export.json').read_text(encoding='utf-8-sig'))
reader=PdfReader(root/'faip-hydrate-risk-north-export-flowline.pdf')
text='\n'.join(p.extract_text() for p in reader.pages)
checks={}
checks['six_A4_pages']=len(reader.pages)==6 and all(abs(float(p.mediabox.width)-595.28)<.02 and abs(float(p.mediabox.height)-841.89)<.02 for p in reader.pages)
parameter_page=reader.pages[2].extract_text()
checks['all_18_parameters_match']=len(before['inputSnapshot'])==18 and all(re.search(r'\b'+re.escape(k)+r'\s+'+re.escape(str(v).removesuffix('.0'))+r'\s+Unconfirmed',parameter_page) for k,v in before['inputSnapshot'].items())
out=before['modelOutputSnapshot']
summary=reader.pages[1].extract_text()
checks['persisted_result_values_match']=all(s in summary for s in [out['riskLabel'],str(out['severity']),str(out['maxSubcooling']),str(out['classification']),str(len(out['transient']['time']))]) and ('Hydrate detected Yes' in summary)==out['hydrateFlag']
checks['snapshot_and_execution_unchanged']=before==after and after['executionMetadata']['attemptCount']==1
checks['no_internal_ids_or_paths']=not re.search(r'\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b|services/inference|apps/api|6dd24a11d145',text,re.I)
checks['three_illustrative_views']=all(s in text for s in ['External view','Longitudinal cutaway','Transverse cross-section']) and text.count('Illustrative assembly and environment')==3 and 'Visualization capture unavailable' not in text
# Independently read actual PDF path operations and match every persisted series segment.
t=out['transient']['time'];v=out['transient']['temperatureProfile'];eq=out['transient']['hydrateEquilibrium']
lo=min(*v,eq);hi=max(*v,eq);span=hi-lo or max(1,abs(hi)*.1);lo-=span*.06;hi+=span*.06
left=87;top=198;width=595.28-88-55;height=330;page_height=float(reader.pages[3].mediabox.height)
point=lambda i:(left+(t[i]-min(t))/(max(t)-min(t) or 1)*width,page_height-(top+height-(v[i]-lo)/(hi-lo)*height))
segments=[];start=None
for args,op in reader.pages[3].get_contents().operations:
    if op==b'm': start=tuple(map(float,args))
    elif op==b'l' and start is not None: segments.append((*start,*map(float,args)));start=tuple(map(float,args))
matched=0
for i in range(1,len(t)):
    expected=(*point(i-1),*point(i))
    if any(all(abs(a-b)<.0001 for a,b in zip(expected,s)) for s in segments): matched+=1
checks['all_99_chart_segments_match_saved_series']=matched==len(t)-1==99
checks['current_asset_not_historical_notice']='current asset revision at export time' in text and 'not frozen' in text
(root/'report-text.txt').write_text(text,encoding='utf-8')
report={'checks':checks,'chartSegmentsVerified':matched,'pageCount':len(reader.pages),'executionAttemptsBefore':before['executionMetadata']['attemptCount'],'executionAttemptsAfter':after['executionMetadata']['attemptCount']}
(root/'content-verification.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps(report,indent=2))
assert all(checks.values()), 'Report verification failed'
