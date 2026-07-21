import Link from "next/link";

export default function NotFound() {
  return (
    <main className="shell">
      <div className="error-page">
        <h1 className="error-page__code">404</h1>
        <h2 className="error-page__title">页面未找到</h2>
        <p className="error-page__desc">
          你访问的页面不存在，或者该日期的推荐尚未生成。
        </p>
        <Link href="/" className="btn btn--primary">
          返回今日看板
        </Link>
      </div>
    </main>
  );
}
