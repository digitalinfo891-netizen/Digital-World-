import { Suspense } from "react";
import LocalizedAboutPage from "@/components/LocalizedAboutPage";

export default function AboutPage() {
  return (
    <Suspense fallback={null}>
      <LocalizedAboutPage />
    </Suspense>
  );
}