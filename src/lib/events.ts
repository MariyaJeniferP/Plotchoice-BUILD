export const NOTIFICATIONS_UPDATED_EVENT = "plotchoice:notifications-updated";

export function dispatchNotificationsUpdated() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
  }
}
