from pathlib import Path
from PIL import Image, ImageOps, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
refs = Path('C:/Users/DANIEL~1/AppData/Local/Temp')
font = ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 26)
small = ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 21)
page = Image.new('RGB', (2080, 1600), '#edf2f6')
d = ImageDraw.Draw(page)
d.text((24, 16), 'FAIP asset-based proof — reference comparison', fill='#112b40', font=font)
d.text((24, 58), 'Supplied visual targets', fill='#112b40', font=small)
d.text((1060, 58), 'Actual browser rendering — not visually accepted', fill='#112b40', font=small)
pipeline = Image.open(refs/'codex-clipboard-127cb447-bde9-435f-bab5-554abe4fa506.png').convert('RGB')
tree = Image.open(refs/'codex-clipboard-143069b5-a973-42ce-8882-ac3161140a4a.png').convert('RGB')
scene = Image.open(HERE/'final-fullscreen.png').convert('RGB')
desktop = Image.open(HERE/'final-desktop.png').convert('RGB')
for img, box in [(pipeline,(24,100,1024,760)),(scene,(1060,100,2060,760)),(tree,(24,820,1024,1500)),(desktop,(1060,820,2060,1500))]:
    fitted=ImageOps.contain(img,(box[2]-box[0],box[3]-box[1]))
    page.paste(fitted,(box[0]+(box[2]-box[0]-fitted.width)//2,box[1]))
d.text((24, 1530), 'References guide appearance only. Saved model outputs and asset dimensions remain separate from illustrative scenery.', font=small, fill='#334b60')
page.save(HERE/'reference-comparison.png')
