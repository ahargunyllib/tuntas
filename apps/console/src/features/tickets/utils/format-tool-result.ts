export const formatToolResult = (result: string) => {
  if (result.trim() === "") {
    return "(empty response)";
  }

  try {
    return JSON.stringify(JSON.parse(result), null, 2);
  } catch {
    return result;
  }
};
