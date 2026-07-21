"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="shell">
      <div className="error-page">
        <h1 className="error-page__code">出错啦</h1>
        <h2 className="error-page__title">页面加载失败</h2>
        <p className="error-page__desc">
          可能是数据文件缺失或临时网络问题。你可以重试，或者返回首页。
        </p>
        <div className="error-page__actions">
          <button onClick={reset} className="btn btn--primary">
            重试
          </button>
          <Link href="/" className="btn">
            返回首页
          </Link>
        </div>
        {error.digest && (
          <p className="error-page__digest">错误编号：{error.digest}</p>
        )}
      </div>
    </main>
  );
}
