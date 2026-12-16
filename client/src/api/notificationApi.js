import axiosClient from "./axiosClient";

export async function getNotifications() {
  const { data } = await axiosClient.get("/notifications");
  return data.notifications || [];
}

export async function markAllNotificationsRead() {
  await axiosClient.patch("/notifications/read-all");
}