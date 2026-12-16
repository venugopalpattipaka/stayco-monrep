let signingOut = false;

export function setSigningOut(active: boolean): void {
  signingOut = active;
}

export function isSigningOut(): boolean {
  return signingOut;
}
