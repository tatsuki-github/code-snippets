import { createApp } from "./app";

createApp().listen(Number(process.env.PORT || 20080), "127.0.0.1", () =>
  console.log("API ready"),
);
