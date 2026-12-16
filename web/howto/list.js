// The portal's help videos. Used by the How-to videos page in the portal and the public page at /howto/.
// who: 'all' = every user, 'l2' = Level 2, Level 3 and Amie (not Level 1), 'l3' = Level 3 and Amie.
// To add a training video later: put the .mp4 and a .jpg poster in this folder and add a line to TRAINING.
window.HOWTO = [
  { id: 'tour', t: 'Full tour of the portal', d: 'A 3-minute tour of everything, at all three access levels, including training courses.', len: '3:21', who: 'l2', sound: true },
  { id: 'signin', t: 'Sign in', d: 'Your email, your password, then the 6-digit code from your authenticator app.', len: '0:22', who: 'all' },
  { id: 'adv_viewas', t: 'All clients and View as client', d: 'Your overview of every client, and seeing the portal as a Level 1, 2 or 3 user.', len: '0:33', who: 'adv' },
  { id: 'adv_mot', t: 'Carry out a Safety MOT', d: 'Start the audit in a client\'s file, give out the actions, then send the report.', len: '0:58', who: 'adv' },
  { id: 'mot', t: 'Your Safety MOT report', d: 'Directors: see your score, open the report and choose who does each action.', len: '0:25', who: 'l3' },
  { id: 'thirdparty_l1', t: 'Add training you\'ve done', d: 'Log a course run by another provider, with a photo of your certificate, under My training.', len: '0:24', who: 'all' },
  { id: 'thirdparty', t: 'Add training done elsewhere', d: 'Log third-party training for anyone on the matrix, with the provider, dates and certificate.', len: '0:27', who: 'l2' },
  { id: 'adv_visits', t: 'Upcoming visits and visit times', d: 'See every upcoming visit, and how the portal catches a finish time before the start.', len: '0:26', who: 'adv' },
  { id: 'changepw', t: 'Change your password', d: 'Change your password from Your account, with your authenticator code.', len: '0:21', who: 'all' },
  { id: 'pc_scan', t: 'Do a pre-use check', d: 'Scan a machine\'s QR label, pass or fail each item, and add a note and photo for a fail.', len: '0:25', who: 'all' },
  { id: 'pc_records', t: 'Pre-use check records', d: 'See every machine\'s status, open checks with their photos, download a PDF or spreadsheet, and add suggestions.', len: '0:22', who: 'l2' },
  { id: 'pc_setup', t: 'Set up machine pre-use checks', d: 'Choose who does checks, write a machine\'s checklist, pick who is told about a fail, and print its QR label.', len: '0:33', who: 'l3' },
  { id: 'home', t: 'Your home page', d: 'Start here, your tasks, file health, New documents and the More section.', len: '0:30', who: 'all' },
  { id: 'phone', t: 'Set up sign-in on your phone', d: 'Signing in on the same phone as your authenticator app? No QR code needed.', len: '0:25', who: 'all' },
  { id: 'documents', t: 'Find and open a document', d: 'Browse, filter or search, then read or download it.', len: '0:22', who: 'all' },
  { id: 'hazard', t: 'Report a hazard', d: 'Spotted something that could hurt someone? Tell us in a minute.', len: '0:23', who: 'all' },
  { id: 'accident', t: 'Report an accident or near miss', d: 'What happened, where, and any injury.', len: '0:25', who: 'all' },
  { id: 'check7', t: 'Answer the 7-day accident check', d: 'A week after an injury: was anyone off work for more than 7 days?', len: '0:17', who: 'all' },
  { id: 'emergency', t: 'Find emergency information', d: 'The 999 address, muster point, key contacts and where to turn things off.', len: '0:19', who: 'all' },
  { id: 'course', t: 'Take a training course', d: 'Videos, quick games and a test, then your certificate of awareness training.', len: '0:43', who: 'all' },
  { id: 'inspection', t: 'Record an inspection', d: 'Van checks, fire alarm tests and more, with a quick yes or no checklist.', len: '0:24', who: 'l2' },
  { id: 'toolbox', t: 'Run a toolbox talk', d: 'Tick who attended, collect signatures on the phone, print the sheet.', len: '0:23', who: 'l2' },
  { id: 'actions', t: 'Complete an action', d: 'Mark an action done, with a note or a photo as proof.', len: '0:22', who: 'l2' },
  { id: 'calendar', t: 'Add dates to your calendar', d: 'Visits and due dates in Outlook, Google or your iPhone.', len: '0:19', who: 'l2' },
  { id: 'starter', t: 'Add a new starter', d: 'Directors: invite someone, choose their level, and give them documents to read and sign and training.', len: '0:36', who: 'l3' },
  { id: 'responders', t: 'Mark first aiders and fire wardens', d: 'Flag first aiders, fire wardens, spill responders and mental health first aiders, with a warning before certificates run out.', len: '0:34', who: 'l2' },
  { id: 'jobroles', t: 'Set up job roles', d: 'Directors: build a pack of risk assessments and training for each job, then tick it when inviting someone.', len: '0:43', who: 'l3' },
  { id: 'standard', t: 'Your standard H&S management system', d: 'For Amie: save a standard set, add it to clients as drafts, then publish all drafts in one go.', len: '0:26', who: 'adv' },
];
window.TRAINING = [];
