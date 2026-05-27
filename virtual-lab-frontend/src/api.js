// src/api.js
const API_URL = "http://localhost:3002/api/templates"; // Match this to your server port

export const saveTemplate = async (templateData) => {
  const response = await fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(templateData),
  });
  return response.json();
};

export const fetchTemplates = async () => {
  const response = await fetch(API_URL);
  return response.json();
};