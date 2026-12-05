export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="relative isolate flex min-h-screen flex-col items-center justify-center overflow-hidden py-12 px-4 sm:px-6 lg:px-8 bg-muted/10">
      <div className="w-full max-w-xl space-y-8">
        {children}
      </div>
    </div>
  );
}