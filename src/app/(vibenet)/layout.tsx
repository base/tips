import "@/styles/vibenet.css";

export default function VibenetLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="vibenet-app">{children}</div>;
}
