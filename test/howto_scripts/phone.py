title('How-to', 'Set up sign-in on your phone', 'No QR code to scan'); W(2800); pg.evaluate('window.__untitle()'); W(500)
pg.evaluate("""async () => {
  sb.auth.mfa.listFactors = async () => ({ data: { all: [] } });
  sb.auth.mfa.enroll = async () => ({ data: { id: 'f9', totp: { qr_code: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>', secret: 'JBSWY3DPEHPK3PXPJBSWY3DP', uri: 'otpauth://totp/x:mark@markswithsparks.example?secret=JBSWY3DPEHPK3PXPJBSWY3DP&issuer=x' } } });
  sb.auth.mfa.challengeAndVerify = async () => ({ data: {}, error: null });
  await startEnrol(); enrolMode(true);
  document.getElementById('otp-link').addEventListener('click', e => e.preventDefault(), true);
  navigator.clipboard.writeText = async () => {};
}""")
W(900)
cap(1, 'First install <u>Microsoft Authenticator</u> or <u>Google Authenticator</u> from the app store', 3200)
cap(2, 'Tap <u>Add to my authenticator app</u>. Your phone opens the app and adds the Bluejai portal', 600); click('#otp-link', after=2600)
cap(3, 'Button did nothing? Open <u>Button didn\'t work?</u> and copy the setup key', 300); click('#enrol-phone summary', after=900); click('#copy-key', after=1800)
cap(4, 'In the app, choose Add account, then Enter a setup key, and paste it', 3200)
cap(5, 'Come back here and type the 6-digit code the app shows', 200); typ('#code2', '493027')
cap(0, 'Then tap <u>Finish set-up</u>. From now on you just type the code each time you sign in', 3200)
