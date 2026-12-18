import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-forest-50 px-4 text-center">
      <h1 className="text-3xl font-bold text-forest-800">404 — Page Not Found</h1>
      <p className="mt-2 text-sm text-slate-600">The page you are looking for does not exist.</p>
      <Link
        href="/login"
        className="mt-5 rounded-xl bg-forest-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-forest-700"
      >
        Back to Maize Leaf Doctor
      </Link>
    </div>
  );
}
