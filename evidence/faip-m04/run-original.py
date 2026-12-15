import importlib.util,json,os,sys,tempfile
from pathlib import Path
root=Path.cwd(); source=root/'apps/api/flowassurance_modelv2_1-main/app/main.py'; inputs=json.loads((root/'services/inference/tests/fixtures/input.json').read_text());sys.dont_write_bytecode=True
with tempfile.TemporaryDirectory(prefix='faip-m04-original-') as working:
 os.chdir(working)
 spec=importlib.util.spec_from_file_location('faip_m04_original',source);legacy=importlib.util.module_from_spec(spec);spec.loader.exec_module(legacy)
 if any(m is None for m in [legacy.scaler,legacy.clf,legacy.reg]):raise RuntimeError('Original artifacts unavailable')
 result=legacy.predict(legacy.InputData(**inputs))
 os.chdir(root)
 (root/'evidence/faip-m04/original-model-output.json').write_text(json.dumps(result,indent=2),encoding='utf8')
 print('Actual original model executed; result saved locally.')
