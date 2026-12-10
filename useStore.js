  resetPassword: email => requireSupabase().auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${window.location.origin}/`
  }),
  updatePassword: password => requireSupabase().auth.updateUser({ password }),
