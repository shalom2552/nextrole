import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { useState } from "react";
import { createQueryClient } from "./api/query-client";
import { PushSync } from "./notifications/PushSync";
import { createAppRouter } from "./router";
import { AccentSync } from "./settings/accent";
import { MotionSync } from "./settings/motion";
import { ThemeSync } from "./settings/theme";
import { UndoProvider } from "./undo/undo";

export function App() {
  const [queryClient] = useState(createQueryClient);
  const [router] = useState(() => createAppRouter());
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeSync />
      <AccentSync />
      <MotionSync />
      <PushSync router={router} />
      <UndoProvider>
        <RouterProvider router={router} />
      </UndoProvider>
    </QueryClientProvider>
  );
}
