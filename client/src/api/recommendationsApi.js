import axiosClient from "./axiosClient";

export async function getAlumniRecommendations(signal) {
  const { data } = await axiosClient.get("/profile/recommendations", { signal });
  return data.recommendations || [];
}
