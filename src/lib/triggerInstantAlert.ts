import type { User } from "firebase/auth";

export async function triggerInstantBudgetAlert(
  user: User | null | undefined,
  type: string,
  category: string
) {
  if (!user || type !== "expense" || !category || category === "ให้ยืม") return;
  try {
    const token = await user.getIdToken();
    await fetch("/api/alerts/check-budget", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ type, category }),
    });
  } catch {
    // Non-blocking background check; silently ignore network/config errors
  }
}
