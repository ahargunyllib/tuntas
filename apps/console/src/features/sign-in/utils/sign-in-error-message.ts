const EMAIL_NOT_ALLOWED = "email_not_allowed";

export const signInErrorMessage = (error: string) =>
  error === EMAIL_NOT_ALLOWED
    ? "This Google account isn't allowed to use the console. Ask whoever runs Tuntas to add your email, or sign in with another account."
    : "Sign-in didn't finish. Try again.";
