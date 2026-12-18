import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import type { UserProfile } from "./types";
import {
  getCurrentIdToken,
  googleSignIn,
  initFirebaseAuthListener,
  logoutGoogle,
} from "./firebase";
import { GoogleSignInScreen } from "./components/GoogleSignInScreen";
import { NameSetupScreen } from "./components/NameSetupScreen";
import { LobbyScreen } from "./components/LobbyScreen";
import { RoomWorkspace } from "./components/RoomWorkspace";
import { OfflineIndicator } from "./components/OfflineIndicator";

function readRoomFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("room");
    return code ? code.trim().toUpperCase() : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isFirstTime, setIsFirstTime] = useState(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [savingName, setSavingName] = useState(false);
  const [authError, setAuthError] = useState("");
  const [nameSetupError, setNameSetupError] = useState("");
  const [pendingRoomCode, setPendingRoomCode] = useState<string | null>(() =>
    readRoomFromUrl()
  );
  const [activeRoom, setActiveRoom] = useState<{
    id: string;
    entryRole: "teacher" | "student";
  } | null>(null);

  const syncSessionWithServer = useCallback(async (idToken: string) => {
    const res = await fetch("/api/auth/session", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
    });
    const data = await res.json();
    if (!res.ok || !data.profile) {
      throw new Error(
        data.error || "نەتوانرا دانیشتنی گووگڵ پشتڕاست بکرێتەوە."
      );
    }
    setUser(data.profile as UserProfile);
    setIsFirstTime(Boolean(data.isFirstTime));
    setAuthError("");
  }, []);

  useEffect(() => {
    const unsubscribe = initFirebaseAuthListener(
      async (_firebaseUser, idToken) => {
        try {
          await syncSessionWithServer(idToken);
        } catch (err) {
          setUser(null);
          setIsFirstTime(false);
          setAuthError(
            err instanceof Error
              ? err.message
              : "نەتوانرا پەیوەندی بە هەژماری گووگڵەوە بکرێت."
          );
        } finally {
          setIsCheckingAuth(false);
          setSigningIn(false);
        }
      },
      () => {
        setUser(null);
        setIsFirstTime(false);
        setActiveRoom(null);
        setIsCheckingAuth(false);
        setSigningIn(false);
      }
    );

    return () => unsubscribe();
  }, [syncSessionWithServer]);

  useEffect(() => {
    if (activeRoom) {
      const url = new URL(window.location.href);
      url.searchParams.set("room", activeRoom.id);
      window.history.replaceState({}, "", url.toString());
    } else {
      const url = new URL(window.location.href);
      if (url.searchParams.has("room") && !pendingRoomCode) {
        url.searchParams.delete("room");
        window.history.replaceState({}, "", url.toString());
      }
    }
  }, [activeRoom, pendingRoomCode]);

  const handleGoogleSignIn = async () => {
    setAuthError("");
    setSigningIn(true);
    try {
      const { idToken } = await googleSignIn();
      await syncSessionWithServer(idToken);
    } catch (err: unknown) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code?: string }).code)
          : "";
      if (
        code === "auth/popup-closed-by-user" ||
        code === "auth/cancelled-popup-request"
      ) {
        setAuthError("چوونەژوورەوە لەلایەن بەکارهێنەرەوە هەڵوەشێنرایەوە.");
      } else if (code === "auth/popup-blocked") {
        setAuthError(
          "وێبگەڕەکەت ڕێگری لە کردنەوەی پەنجەرەی گووگڵ کرد. تکایە ڕێگە بدە بە پەنجەرە نوێیەکان."
        );
      } else if (code === "auth/unauthorized-domain") {
        setAuthError(
          "ئەم دۆمەینە لە Firebase Authentication ڕێگەپێنەدراوە."
        );
      } else {
        setAuthError(
          err instanceof Error
            ? err.message
            : "چوونەژوورەوە بە گووگڵ سەرکەوتوو نەبوو."
        );
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleUpdateName = async (fullName: string) => {
    setNameSetupError("");
    setSavingName(true);
    try {
      const idToken = await getCurrentIdToken();
      if (!idToken) {
        throw new Error("دانیشتنەکەت بەسەرچووە. تکایە دووبارە بە گووگڵ بچۆ ژوورەوە.");
      }
      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ fullName }),
      });
      const data = await res.json();
      if (!res.ok || !data.profile) {
        throw new Error(data.error || "نەتوانرا ناوەکە پاشەکەوت بکرێت.");
      }
      setUser(data.profile as UserProfile);
      setIsFirstTime(false);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "نەتوانرا ناوەکە نوێ بکرێتەوە.";
      setNameSetupError(msg);
      throw new Error(msg);
    } finally {
      setSavingName(false);
    }
  };

  const handleSignOut = async () => {
    await logoutGoogle();
    setActiveRoom(null);
    setUser(null);
    setIsFirstTime(false);
    setAuthError("");
    setNameSetupError("");
  };

  return (
    <>
      {isCheckingAuth ? (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
            <Loader2 className="w-5 h-5 animate-spin text-blue-700" />
            <span>پشکنینی هەژماری گووگڵ...</span>
          </div>
        </div>
      ) : !user ? (
        <GoogleSignInScreen
          pendingRoomCode={pendingRoomCode}
          loading={signingIn}
          error={authError}
          onGoogleSignIn={handleGoogleSignIn}
        />
      ) : isFirstTime ? (
        <NameSetupScreen
          user={user}
          saving={savingName}
          error={nameSetupError}
          onCompleteName={handleUpdateName}
          onSignOut={handleSignOut}
        />
      ) : activeRoom ? (
        <RoomWorkspace
          roomId={activeRoom.id}
          entryRole={activeRoom.entryRole}
          user={user}
          onUpdateName={handleUpdateName}
          onExitRoom={() => setActiveRoom(null)}
        />
      ) : (
        <LobbyScreen
          user={user}
          pendingRoomCode={pendingRoomCode}
          onClearPendingRoom={() => setPendingRoomCode(null)}
          onEnterRoom={(id, entryRole) => setActiveRoom({ id, entryRole })}
          onUpdateName={handleUpdateName}
          onSignOut={handleSignOut}
        />
      )}
      <OfflineIndicator />
    </>
  );
}
