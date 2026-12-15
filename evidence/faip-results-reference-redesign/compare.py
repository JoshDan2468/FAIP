from PIL import Image,ImageOps,ImageDraw
from pathlib import Path
ref=Image.open(r'C:/Users/DANIEL~1/AppData/Local/Temp/codex-clipboard-ede6e29c-a3d4-45a8-bdba-85443f447cda.png').convert('RGB')
actual=Image.open('evidence/faip-results-reference-redesign/01-default-results.png').convert('RGB')
canvas=Image.new('RGB',(1672,520),'white');d=ImageDraw.Draw(canvas)
for x,img,label in [(0,ref,'SUPPLIED REFERENCE'),(836,actual,'ACTUAL WEBGL APPLICATION')]:
 fitted=ImageOps.contain(img,(836,480));canvas.paste(fitted,(x,32));d.text((x+12,10),label,fill='#10283e')
canvas.save('evidence/faip-results-reference-redesign/reference-comparison.png')
