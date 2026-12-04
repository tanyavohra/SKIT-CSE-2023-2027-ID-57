import axiosClient from "./axiosClient";

export async function isCareerChatReady() {
  const { data } = await axiosClient.get("/chatbot/status", { timeout: 10000 });
  return data.ready === true;
}

export async function sendCareerChat(messages) {
  const { data } = await axiosClient.post("/chatbot/chat", { messages });
  return data.reply;
}
