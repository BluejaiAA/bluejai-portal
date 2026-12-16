# Builds the sample risk assessment PDFs for the Window Wizards demo client (made-up company).
# Output: web/demo/*.pdf plus web/demo/ras.json (title, ref, folder, site code, file).
import json, os
from reportlab.lib.pagesizes import A4, landscape
from reportlab.platypus import SimpleDocTemplate, Paragraph, Table, TableStyle, Spacer
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib import colors
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

pdfmetrics.registerFont(TTFont('DV', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'))
pdfmetrics.registerFont(TTFont('DVB', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'))
OUT = os.path.join(os.path.dirname(__file__), '..', 'web', 'demo'); os.makedirs(OUT, exist_ok=True)
BLUE = colors.HexColor('#1F6FB2')
st = lambda size=9, bold=False, col=colors.black, lead=None: ParagraphStyle('x', fontName='DVB' if bold else 'DV', fontSize=size, leading=lead or size * 1.3, textColor=col)
RC = {'L': colors.HexColor('#caecc8'), 'M': colors.HexColor('#f9dca4'), 'H': colors.HexColor('#f9bebe')}
RL = {'L': 'Low', 'M': 'Medium', 'H': 'High'}

RAS = [
 # (file, folder, site, title, scope, people, rows[(hazard, who/how, controls, further action, risk)])
 ('office', 'off', 'TF', 'Office and administration work', 'General office work in the Treforest factory office.', 'Office staff, visitors',
  [('Slips and trips', 'Staff and visitors; trailing cables, boxes in walkways.', 'Cables routed along walls; good housekeeping; spills cleaned straight away.', 'Add the office to the weekly workplace inspection.', 'L'),
   ('Electrical equipment', 'Staff; shock or fire from damaged leads.', 'Equipment checked by users before use; portable appliance testing in date.', 'None.', 'L'),
   ('Lone working (early or late)', 'Office administrator; no one to raise the alarm.', 'Lone working arrangement; check-in with the operations manager.', 'None.', 'L'),
   ('Fire', 'Everyone; smoke and burns.', 'Fire alarm tested weekly; clear exits; fire marshals trained.', 'None.', 'L')]),
 ('dse', 'off', None, 'Display screen equipment (DSE)', 'Staff who use computers for an hour or more at a time.', 'Office, sales and showroom staff',
  [('Poor posture', 'DSE users; back, neck and shoulder aches.', 'Adjustable chairs; DSE self-assessments done; screens at eye level.', 'Repeat self-assessments when anyone moves desk.', 'L'),
   ('Eye strain', 'DSE users; tired eyes and headaches.', 'Regular breaks from the screen; eye tests offered.', 'None.', 'L'),
   ('Laptop use away from a desk', 'Sales advisers; poor posture.', 'Laptop stands and separate keyboards provided.', 'None.', 'L')]),
 ('showroom', 'off', 'CS', 'Showroom and customer areas', 'The Cardiff showroom, display windows and doors, and customer areas.', 'Showroom staff, customers, children visiting with customers',
  [('Display frames and glass falling', 'Customers and staff; crush or cuts.', 'Display units fixed to walls; glass is toughened or laminated.', 'Check the fixings monthly.', 'M'),
   ('Slips at the entrance in wet weather', 'Customers and staff.', 'Entrance mat; wet floor sign used.', 'None.', 'L'),
   ('Violence and aggression', 'Showroom staff; verbal abuse from upset customers.', 'Two staff on shift where possible; complaints passed to the manager.', 'Conflict awareness talk for showroom staff.', 'M')]),
 ('saw', 'wks', 'TF', 'Profile cutting (double-mitre saw)', 'Cutting uPVC and aluminium profiles on the double-mitre saw.', 'Cutting and welding operators',
  [('Contact with the blade', 'Operators; serious cuts or amputation.', 'Fixed and interlocked guards; two-hand controls; only trained operators.', 'Interlock checks added to the daily pre-use check.', 'H'),
   ('PVC dust', 'Operators; breathing in dust, eye irritation.', 'Dust extraction at the saw; LEV tested every 14 months; safety glasses.', 'None.', 'M'),
   ('Noise', 'Operators and others nearby; hearing damage.', 'Hearing protection zone marked; ear defenders worn; noise assessment done.', 'Hearing checks for operators.', 'M'),
   ('Handling long lengths', 'Operators; strains, striking others.', 'Roller stands; two-person handling for lengths over 4 metres.', 'None.', 'M')]),
 ('welding', 'wks', 'TF', 'Welding and corner cleaning', 'Four-head welder and corner cleaning machine.', 'Cutting and welding operators',
  [('Hot plates (burns)', 'Operators; burns from heater plates.', 'Guards in place; heat-resistant gloves; warning signs.', 'None.', 'M'),
   ('Trapping in moving parts', 'Operators; crush injuries.', 'Interlocked guards; emergency stops tested weekly.', 'None.', 'H'),
   ('Fumes from overheated PVC', 'Operators; irritation to the lungs.', 'Temperature controls set by the manufacturer; good ventilation.', 'None.', 'L')]),
 ('glazing', 'wks', 'TF', 'Glazing and glass handling', 'Fitting sealed units into frames, and moving and racking glass.', 'Glazing operatives',
  [('Cuts from glass edges', 'Glazing operatives; serious cuts to hands and arms.', 'Cut-resistant gloves and arm guards; glass carried in A-frames.', 'Reminder after a first aid case: gloves must be worn when racking.', 'H'),
   ('Heavy sealed units', 'Glazing operatives; back injuries.', 'Glass lifting vacuum for large units; two-person lifts.', 'None.', 'M'),
   ('Sealants and cleaners', 'Glazing operatives; skin irritation.', 'COSHH assessments in place; nitrile gloves.', 'None.', 'L')]),
 ('warehouse', 'wks', 'BW', 'Warehouse and racking', 'Storage of finished frames and glass at the Bridgend warehouse.', 'Warehouse staff, drivers, visitors',
  [('Collapse of racking', 'Everyone in the warehouse; crushed by falling stock.', 'Racking inspected yearly by an expert and weekly by the warehouse lead; load notices displayed.', 'Replace the damaged barrier by bay 3.', 'M'),
   ('Falling stock', 'Warehouse staff; struck by frames.', 'Heavy items stored low; frames strapped in stillages.', 'None.', 'M'),
   ('Working at height', 'Warehouse staff; falls when reaching high stock.', 'Stepladders checked; no climbing racking.', 'None.', 'M')]),
 ('forklift', 'act', 'BW', 'Forklift truck operations', 'Using the counterbalance forklift for loading, unloading and moving stock.', 'Forklift drivers, pedestrians, delivery drivers',
  [('Forklift hitting pedestrians', 'Pedestrians; serious or fatal injuries.', 'Marked pedestrian routes with barriers; blue spot lights; hi-vis worn.', 'Review the layout at bay 3 after the near miss.', 'H'),
   ('Untrained drivers', 'Drivers and others.', 'Only certificated drivers; keys kept by the warehouse lead; refresher every 3 years.', 'None.', 'M'),
   ('Overturning', 'Drivers; crushed.', 'Seat belts worn; loads within capacity; daily pre-use checks.', 'None.', 'M'),
   ('LPG gas cylinders', 'Drivers; fire, cold burns.', 'Caged outdoor storage; trained staff only change cylinders; gloves.', 'None.', 'M')]),
 ('manual', 'act', None, 'Manual handling of frames', 'Lifting and carrying finished frames, profiles and glass.', 'Factory, warehouse and delivery staff',
  [('Lifting heavy or awkward frames', 'Staff; back and shoulder injuries.', 'Two-person lift for frames over 25 kg; trolleys and frame dollies; manual handling training.', 'Two-person lift sign at goods in (done).', 'M'),
   ('Carrying through doorways and on sites', 'Delivery drivers; trips and strains.', 'Route checked before carrying; protective footwear.', 'None.', 'M')]),
 ('delivery', 'act', 'BW', 'Delivering frames to customers', 'Delivering finished frames to homes and building sites.', 'Delivery drivers',
  [('Driving for work', 'Drivers and the public; road traffic collisions.', 'Licence checks; vehicle checks; no phone use while driving.', 'None.', 'M'),
   ('Unloading at customers\' homes', 'Drivers and the public; dropped frames, strains.', 'Two-person deliveries for large frames; straps and frame racks.', 'None.', 'M'),
   ('Building sites', 'Drivers; site traffic and hazards.', 'Follow the site\'s own rules; hi-vis and safety boots.', 'None.', 'M')]),
 ('solvent', 'act', 'TF', 'Using PVC solvent cleaner', 'Cleaning frames after welding with solvent cleaner.', 'Cutting and welding operators, glazing operatives',
  [('Breathing vapour', 'Operators; dizziness and headaches.', 'Used in small amounts in a well ventilated area; lids kept on.', 'None.', 'L'),
   ('Skin contact', 'Operators; dermatitis.', 'Nitrile gloves; skin checks; hand cream provided.', 'None.', 'L'),
   ('Fire', 'Everyone; flammable liquid.', 'Stored in the flammables cabinet; no smoking or hot work nearby.', 'None.', 'M')]),
 ('firstaid', 'fa', None, 'First aid needs assessment', 'First aid cover for all three sites, based on the people and the work at each.', 'Everyone',
  [('Treforest factory (higher risk: machinery and glass)', 'About 15 people.', 'Two First Aid at Work first aiders; kits in the office, glazing bay and canteen; eye wash stations.', 'Train a third first aider for holiday cover.', 'M'),
   ('Cardiff showroom (low risk)', 'About 4 staff plus customers.', 'One Emergency First Aid at Work first aider; one kit.', 'None.', 'L'),
   ('Bridgend warehouse (forklift and racking)', 'About 5 people.', 'One First Aid at Work first aider; one kit.', 'None.', 'M')]),
 ('yard', 'trn', 'BW', 'Yard and vehicle movement', 'Vehicles, forklifts and people in the yard at the Bridgend warehouse.', 'Staff, delivery drivers, visitors',
  [('Vehicles reversing', 'Pedestrians; struck by vehicles.', 'One-way system; reversing only with a banksman; pedestrian walkway.', 'None.', 'H'),
   ('Visiting drivers', 'Visiting drivers; unfamiliar with the site.', 'Visiting drivers wait in the driver area; site rules given at the gate.', 'None.', 'M')]),
]

def build(f, folder, site, title, scope, people, rows, n):
    ref = f'WW-RA-{n:02d}'
    doc = SimpleDocTemplate(os.path.join(OUT, f + '.pdf'), pagesize=landscape(A4), leftMargin=36, rightMargin=36, topMargin=30, bottomMargin=30, title=f'{title} ({ref})', author='Window Wizards Ltd (sample)')
    W = landscape(A4)[0] - 72
    banner = Table([[Paragraph('SAMPLE DOCUMENT FOR DEMONSTRATION ONLY. Window Wizards Ltd is a made-up company.', st(9, True, colors.white))]], colWidths=[W])
    banner.setStyle(TableStyle([('BACKGROUND', (0, 0), (-1, -1), colors.HexColor('#7a2b2b')), ('TOPPADDING', (0, 0), (-1, -1), 5), ('BOTTOMPADDING', (0, 0), (-1, -1), 5)]))
    sitename = {'TF': 'Treforest factory', 'CS': 'Cardiff showroom', 'BW': 'Bridgend warehouse', None: 'All sites'}[site]
    info = Table([[Paragraph('<b>Window Wizards Ltd</b><br/>Risk assessment', st(10)), Paragraph(f'<b>Ref:</b> {ref}<br/><b>Version:</b> 1.0', st(9)), Paragraph(f'<b>Site:</b> {sitename}<br/><b>Assessed by:</b> Siân Hughes, Operations manager', st(9)), Paragraph('<b>Date:</b> December 2026<br/><b>Review:</b> December 2027', st(9))]], colWidths=[W * .28, W * .18, W * .34, W * .2])
    info.setStyle(TableStyle([('BOX', (0, 0), (-1, -1), .5, colors.grey), ('INNERGRID', (0, 0), (-1, -1), .5, colors.lightgrey), ('VALIGN', (0, 0), (-1, -1), 'TOP')]))
    head = [Paragraph(h, st(9, True, colors.white)) for h in ('Hazard', 'Who might be harmed and how', 'Controls in place', 'Further action', 'Risk')]
    data = [head] + [[Paragraph(a, st(9, True)), Paragraph(b, st(9)), Paragraph(c, st(9)), Paragraph(d, st(9)), Paragraph(RL[r], st(9, True))] for a, b, c, d, r in rows]
    t = Table(data, colWidths=[W * .18, W * .22, W * .32, W * .2, W * .08], repeatRows=1)
    ts = [('BACKGROUND', (0, 0), (-1, 0), BLUE), ('GRID', (0, 0), (-1, -1), .5, colors.grey), ('VALIGN', (0, 0), (-1, -1), 'TOP'), ('TOPPADDING', (0, 0), (-1, -1), 5), ('BOTTOMPADDING', (0, 0), (-1, -1), 6)]
    ts += [('BACKGROUND', (4, i + 1), (4, i + 1), RC[r[4]]) for i, r in enumerate(rows)]
    t.setStyle(TableStyle(ts))
    story = [banner, Spacer(1, 10), Paragraph(title, st(18, True, BLUE, 22)), Spacer(1, 6), info, Spacer(1, 8),
             Paragraph(f'<b>What this covers:</b> {scope}', st(9.5)), Paragraph(f'<b>People at risk:</b> {people}', st(9.5)), Spacer(1, 8), t, Spacer(1, 10),
             Paragraph('Everyone covered by this assessment must read it and follow the controls. Tell your manager straight away if something changes or a control is not working. The assessment is reviewed every year, and sooner after an accident or a change in the work.', st(8.5, col=colors.HexColor('#444444')))]
    doc.build(story)
    return {'file': f + '.pdf', 'folder': folder, 'site': site, 'title': title, 'ref': ref, 'summary': scope, 'kb': max(1, os.path.getsize(os.path.join(OUT, f + '.pdf')) // 1024)}

meta = [build(*r, n=i + 1) for i, r in enumerate(RAS)]
json.dump(meta, open(os.path.join(OUT, 'ras.json'), 'w'), indent=1)
print(len(meta), 'built')
