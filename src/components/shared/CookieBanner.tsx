import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';

const CookieBanner: React.FC = () => {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (localStorage.getItem('hz_cookie') === null) {
        setShow(true);
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, []);

  const accept = () => {
    localStorage.setItem('hz_cookie', '1');
    setShow(false);
  };

  // Remember "decline" too, otherwise the banner pops up again on every visit.
  const decline = () => {
    localStorage.setItem('hz_cookie', '0');
    setShow(false);
  };

  return (
    <div className={`cookie ${show ? 'show' : ''}`}>
      <div className="cookie-text">
        {/* Short version on phones so the banner stays one row and never covers the Shop button */}
        <span className="cookie-long">We use cookies to enhance your experience. By continuing to visit this site you agree to our use of cookies.</span>
        <span className="cookie-short">We use cookies.</span>{' '}
        <Link to="/terms">Learn more</Link>.
      </div>
      <div className="cookie-btns">
        <button className="btn-cd" onClick={decline}>
          Decline
        </button>
        <button className="btn-ca" onClick={accept}>
          Accept
        </button>
      </div>
    </div>
  );
};

export default CookieBanner;
