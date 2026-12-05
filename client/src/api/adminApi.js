// src/api/adminApi.js
// Admin-only endpoints (the server rejects anyone who isn't an admin).
import axiosClient from "./axiosClient";

// GET /api/admin/pending-users -> accounts waiting for review
export async function getPendingUsers() {
  const { data } = await axiosClient.get("/admin/pending-users");
  return Array.isArray(data?.users) ? data.users : [];
}

// PATCH /api/admin/approve/:userId
export async function approveUser(userId) {
  const { data } = await axiosClient.patch(`/admin/approve/${userId}`);
  return data;
}

// PATCH /api/admin/reject/:userId   { statusMessage }  (reason required)
export async function rejectUser(userId, statusMessage) {
  const { data } = await axiosClient.patch(`/admin/reject/${userId}`, { statusMessage });
  return data;
}

// PATCH /api/admin/request-changes/:userId   { statusMessage }  (note required)
export async function requestChanges(userId, statusMessage) {
  const { data } = await axiosClient.patch(`/admin/request-changes/${userId}`, { statusMessage });
  return data;
}

// PATCH /api/admin/suspend/:userId   { statusMessage }  (approved users only)
export async function suspendUser(userId, statusMessage) {
  const { data } = await axiosClient.patch(`/admin/suspend/${userId}`, { statusMessage });
  return data;
}

// PATCH /api/admin/reactivate/:userId   (suspended users only)
export async function reactivateUser(userId) {
  const { data } = await axiosClient.patch(`/admin/reactivate/${userId}`);
  return data;
}