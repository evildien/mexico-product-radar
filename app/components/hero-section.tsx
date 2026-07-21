export function HeroSection() {
  return (
    <section className="hero">
      <div className="hero__content">
        <h1 className="hero__title">墨西哥选品雷达</h1>
        <p className="hero__subtitle">
          每天帮你盯着墨西哥三大电商平台，挑一款<strong>带电或带芯片</strong>的潜力新品，
          告诉你值不值得拿样品测试。
        </p>
        <ul className="hero__features">
          <li>
            <span className="hero__check">✓</span>
            覆盖 TikTok Shop / Mercado Libre / Temu
          </li>
          <li>
            <span className="hero__check">✓</span>
            公开页面 + FastMoss 真实销量交叉验证
          </li>
          <li>
            <span className="hero__check">✓</span>
            直接给出「打样 / 观察 / 跳过」决策建议
          </li>
        </ul>
      </div>
    </section>
  );
}
