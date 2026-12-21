import { redirect } from "next/navigation";

// Preserve old bookmarks without retaining the retired standalone inquiry form.
export default function InquiryPage() {
  redirect("/services");
}
