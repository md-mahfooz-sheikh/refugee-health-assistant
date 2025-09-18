import React from 'react';

const LoadingSpinner = ({ message, size = 'medium', overlay = false }) => {
  const sizeClass = {
    small: 'spinner-sm',
    medium: 'spinner-md',
    large: 'spinner-lg'
  }[size] || 'spinner-md';

  const SpinnerComponent = () => (
    <div className={`loading-spinner ${sizeClass}`}>
      <div className="spinner-ring">
        <div></div>
        <div></div>
        <div></div>
        <div></div>
      </div>
      {message && (
        <p className="spinner-message" aria-live="polite">
          {message}
        </p>
      )}
    </div>
  );

  if (overlay) {
    return (
      <div className="loading-overlay" role="status" aria-label={message || 'Loading'}>
        <SpinnerComponent />
      </div>
    );
  }

  return <SpinnerComponent />;
};

export default LoadingSpinner;
