import { initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from "firebase/auth";
import firebaseConfig from "../firebase-applet-config.json";

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

const provider = new GoogleAuthProvider();
provider.addScope("https://www.googleapis.com/auth/userinfo.email");
provider.addScope("https://www.googleapis.com/auth/userinfo.profile");
provider.setCustomParameters({ prompt: "select_account" });

// Strictly cache OAuth access token in memory only (never in localStorage/sessionStorage)
let cachedAccessToken: string | null = null;

export const initFirebaseAuthListener = (
  onSignedIn: (user: User, idToken: string) => Promise<void> | void,
  onSignedOut: () => void
) => {
  return onAuthStateChanged(auth, async (user) => {
    if (!user) {
      cachedAccessToken = null;
      onSignedOut();
      return;
    }
    try {
      const idToken = await user.getIdToken();
      await onSignedIn(user, idToken);
    } catch {
      cachedAccessToken = null;
      onSignedOut();
    }
  });
};

export const googleSignIn = async (): Promise<{
  user: User;
  idToken: string;
  accessToken: string | null;
}> => {
  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  cachedAccessToken = credential?.accessToken ?? null;
  const idToken = await result.user.getIdToken();
  return {
    user: result.user,
    idToken,
    accessToken: cachedAccessToken,
  };
};

export const getCurrentIdToken = async (): Promise<string | null> => {
  if (!auth.currentUser) return null;
  return auth.currentUser.getIdToken();
};

export const getAccessToken = (): string | null => cachedAccessToken;

export const logoutGoogle = async (): Promise<void> => {
  cachedAccessToken = null;
  await auth.signOut();
};
