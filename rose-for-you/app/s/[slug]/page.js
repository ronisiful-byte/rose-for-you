import Receiver from "@/components/Receiver";

export const metadata = {
  title: "A rose for you",
  robots: { index: false, follow: false },
};

export default async function Page({ params }) {
  const { slug } = await params;
  return <Receiver slug={String(slug || "").toLowerCase()} />;
}
