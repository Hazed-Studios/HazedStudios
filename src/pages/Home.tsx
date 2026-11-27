import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

interface HomeProps {
  onOpenCart: () => void;
}

const PageLoader = () => (
  <div style={{ position: 'fixed', inset: 0, zIndex: 99999, display: 'flex', justifyContent: 'center', alignItems: 'center', backgroundColor: '#faf6f0' }}>
    <img
      src={`${import.meta.env.BASE_URL}images/logo.png`}
      alt="Loading..."
      style={{ height: '140px', objectFit: 'contain', animation: 'pulse 1.5s ease-in-out infinite' }}
    />
    <style>{`@keyframes pulse { 0%, 100% { opacity: 0.5; transform: scale(0.95); } 50% { opacity: 1; transform: scale(1); } }`}</style>
  </div>
);

// Web-optimised copy of IMG_9107.webp (1600x2400, ~160 KB instead of 4000x6000, ~1.5 MB)
const heroImageUrl = `${import.meta.env.BASE_URL}images/opt/hero.webp`;

const Home: React.FC<HomeProps> = () => {
  const navigate = useNavigate();
  const [imgLoaded, setImgLoaded] = useState(false);

  useEffect(() => {
    const img = new Image();
    img.onload = () => setImgLoaded(true);
    // Never leave the visitor stuck on the loader if the photo fails or is slow.
    img.onerror = () => setImgLoaded(true);
    const fallback = setTimeout(() => setImgLoaded(true), 4000);
    img.src = heroImageUrl;
    return () => clearTimeout(fallback);
  }, []);

  return (
    <div className="home-wrapper">
      {!imgLoaded && <PageLoader />}
      <section className="hero" style={{ backgroundImage: `url('${heroImageUrl}')`, opacity: imgLoaded ? 1 : 0, transition: 'opacity 0.8s ease' }}>
        <div className="hero-bg-blur" style={{ backgroundImage: `url('${heroImageUrl}')` }} aria-hidden="true" />
        <img className="hero-desktop-img" src={heroImageUrl} alt="Hazed Studios — Natural Linen and Baby Blue shirts" />
        <div className="hero-content" style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', zIndex: 10 }}>
          <button
            className="hero-btn"
            onClick={() => navigate('/shop')}
          >
            <span>Shop Now</span>
          </button>
        </div>
      </section>

      <div className="mq" aria-hidden="true">
        <div className="mq-track">
          {[...Array(12)].map((_, idx) => (
            <div className="mq-item" key={idx}>
              Through The Haze, Elegance Remains <span style={{ color: 'var(--cr)', margin: '0 8px', fontStyle: 'normal' }}>|</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default Home;
