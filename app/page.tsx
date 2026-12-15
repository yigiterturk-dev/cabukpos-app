import { redirect } from "next/navigation";

// Tanıtım sayfası yok: doğrudan panel; oturum yoksa proxy /giris'e atar.
export default function Home() {
  redirect("/yonetim");
}
