export function onboardingStep(profile, user) {
  if (!profile.verified && !user.emailVerified) return 'verify'
  if (!profile.countryConfirmed) return 'region'
  if (!profile.disclaimerAccepted) return 'disclaimer'
  return 'signed'
}
