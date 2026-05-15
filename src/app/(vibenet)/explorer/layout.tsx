import { ExplorerHeader } from "./_header";

export default function ExplorerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <ExplorerHeader />
      {children}
    </>
  );
}
