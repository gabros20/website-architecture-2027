export const secondStepWords = {
  title: "A second step when you sign in",
  text: "After your password we ask for a code from an app on your phone. Somebody who knows your password still can't get in.",
  noPassword: "The first step is a password, and this account has none yet. Set one first.",
  password: "Password",
  begin: "Turn it on",
  isOn: "On",
  on: {
    app: "1. Scan this with your app",
    scan: "Any app for codes will do, such as the password manager that you already have, or Google Authenticator.",
    picture: "QR code for your app",
    here: "The app is on this device",
    key: "Or type this key into it:",
    spare: "2. Put these codes away",
    keep: "Each of them lets you in once without your phone. We show them only now. Keep them where you find them when the phone is gone.",
    copy: "Copy the codes",
    copied: "Copied",
    last: "3. Type what the app shows",
    code: "Six digits",
    send: "Turn it on",
  },
  off: {
    text: "You have a new phone, or no codes left? Turn it off and on again. You then get a new key and ten new codes.",
    send: "Turn it off",
  },
  ask: {
    title: "Your code",
    text: "Open the app on your phone and type the six digits it shows.",
    code: "Six digits",
    send: "Sign in",
    lost: "I don't have my phone",
    spare: {
      text: "Use one of the ten codes that you put away when you turned this on. Each works once.",
      code: "One of your codes",
      back: "Use the app",
    },
    again: "Start again with your password",
  },
};

export const secondStepProblems = {
  appCode: "Type the six digits from the app.",
  spareCode: "Type one of your codes.",
  INVALID_CODE: "This code isn't right. The app shows a new one every thirty seconds.",
  INVALID_BACKUP_CODE: "This code isn't right, or you've used it already.",
  INVALID_TWO_FACTOR_COOKIE: "That took too long. Start again with your password.",
  TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE: "Five wrong codes. Start again with your password.",
  secondStep: "This account has a second step. Sign in with your password, then with the code.",
};
