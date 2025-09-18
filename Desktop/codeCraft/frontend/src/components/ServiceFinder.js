import React, { useState } from 'react';

const ServiceFinder = ({ services, userLocation, translate }) => {
  const [selectedType, setSelectedType] = useState('all');
  const [showMap, setShowMap] = useState(false);

  const serviceTypes = [
    { key: 'all', label: translate('services.all') },
    { key: 'clinic', label: translate('services.clinic') },
    { key: 'hospital', label: translate('services.hospital') },
    { key: 'pharmacy', label: translate('services.pharmacy') },
    { key: 'emergency', label: translate('services.emergency') }
  ];

  const filteredServices = selectedType === 'all' 
    ? services 
    : services.filter(service => service.type === selectedType);

  const getServiceIcon = (type) => {
    const icons = {
      clinic: '🏥',
      hospital: '🏨',
      pharmacy: '💊',
      emergency: '🚑',
      default: '🏥'
    };
    return icons[type] || icons.default;
  };

  const formatDistance = (distance) => {
    if (distance < 1) {
      return `${Math.round(distance * 1000)}m`;
    }
    return `${distance.toFixed(1)}km`;
  };

  const formatOperatingHours = (hours) => {
    if (!hours) return translate('services.hours_unknown');
    if (typeof hours === 'string') return hours;
    
    // If hours is an object with days
    const today = new Date().toLocaleDateString('en', { weekday: 'long' }).toLowerCase();
    return hours[today] || translate('services.hours_unknown');
  };

  const makePhoneCall = (phoneNumber) => {
    if (!phoneNumber) return;
    window.location.href = `tel:${phoneNumber}`;
  };

  const openDirections = (service) => {
    if (!service.latitude || !service.longitude) return;
    
    const url = userLocation 
      ? `https://www.google.com/maps/dir/${userLocation.latitude},${userLocation.longitude}/${service.latitude},${service.longitude}`
      : `https://www.google.com/maps/search/?api=1&query=${service.latitude},${service.longitude}`;
    
    window.open(url, '_blank');
  };

  const shareService = (service) => {
    const text = `${service.name}\n${service.address}\n${service.phone ? `📞 ${service.phone}` : ''}`;
    
    if (navigator.share) {
      navigator.share({
        title: service.name,
        text: text,
        url: service.latitude && service.longitude 
          ? `https://www.google.com/maps/search/?api=1&query=${service.latitude},${service.longitude}`
          : undefined
      });
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      alert(translate('services.copied_to_clipboard'));
    }
  };

  if (!services || services.length === 0) {
    return (
      <div className="service-finder">
        <h2>{translate('services.title')}</h2>
        <div className="no-services">
          <p>{translate('services.none_found')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="service-finder">
      <div className="services-header">
        <h2>{translate('services.title')}</h2>
        <p className="services-count">
          {translate('services.found_count', { count: filteredServices.length })}
        </p>
      </div>

      {/* Service type filter */}
      <div className="service-filters">
        <div className="filter-group">
          <label htmlFor="service-type" className="sr-only">
            {translate('services.filter_by_type')}
          </label>
          <select
            id="service-type"
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="form-select"
          >
            {serviceTypes.map(type => (
              <option key={type.key} value={type.key}>
                {type.label}
              </option>
            ))}
          </select>
        </div>
        
        <button
          onClick={() => setShowMap(!showMap)}
          className="btn btn-outline btn-sm"
          aria-expanded={showMap}
        >
          {showMap ? '📋' : '🗺️'} 
          {showMap ? translate('services.show_list') : translate('services.show_map')}
        </button>
      </div>

      {/* Services list */}
      <div className="services-list">
        {filteredServices.map((service) => (
          <div key={service.id} className="service-card">
            <div className="service-header">
              <div className="service-title">
                <span className="service-icon" role="img" aria-hidden="true">
                  {getServiceIcon(service.type)}
                </span>
                <h3 className="service-name">{service.name}</h3>
              </div>
              
              <div className="service-type-badge">
                {translate(`services.type.${service.type}`)}
              </div>
            </div>

            <div className="service-details">
              {service.address && (
                <div className="service-address">
                  <span className="detail-icon" role="img" aria-hidden="true">📍</span>
                  <span>{service.address}</span>
                </div>
              )}

              {service.phone && (
                <div className="service-phone">
                  <span className="detail-icon" role="img" aria-hidden="true">📞</span>
                  <a 
                    href={`tel:${service.phone}`}
                    className="phone-link"
                    aria-label={translate('services.call', { name: service.name })}
                  >
                    {service.phone}
                  </a>
                </div>
              )}

              {service.distance && (
                <div className="service-distance">
                  <span className="detail-icon" role="img" aria-hidden="true">📏</span>
                  <span>{formatDistance(service.distance)} {translate('services.away')}</span>
                </div>
              )}

              {service.operating_hours && (
                <div className="service-hours">
                  <span className="detail-icon" role="img" aria-hidden="true">🕒</span>
                  <span>{formatOperatingHours(service.operating_hours)}</span>
                </div>
              )}

              {service.languages_supported && (
                <div className="service-languages">
                  <span className="detail-icon" role="img" aria-hidden="true">🌐</span>
                  <span>{Array.isArray(service.languages_supported) 
                    ? service.languages_supported.join(', ')
                    : service.languages_supported}
                  </span>
                </div>
              )}
            </div>

            <div className="service-actions">
              {service.phone && (
                <button
                  onClick={() => makePhoneCall(service.phone)}
                  className="btn btn-primary btn-sm"
                >
                  📞 {translate('services.call')}
                </button>
              )}

              {(service.latitude && service.longitude) && (
                <button
                  onClick={() => openDirections(service)}
                  className="btn btn-outline btn-sm"
                >
                  🗺️ {translate('services.directions')}
                </button>
              )}

              <button
                onClick={() => shareService(service)}
                className="btn btn-outline btn-sm"
                aria-label={translate('services.share', { name: service.name })}
              >
                📤 {translate('services.share')}
              </button>
            </div>

            {/* Service specialties/services offered */}
            {service.services_offered && (
              <div className="service-specialties">
                <h4>{translate('services.specialties')}</h4>
                <div className="specialties-list">
                  {(Array.isArray(service.services_offered) 
                    ? service.services_offered 
                    : service.services_offered.split(',')
                  ).map((specialty, index) => (
                    <span key={index} className="specialty-tag">
                      {specialty.trim()}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Map placeholder (would integrate with Google Maps or similar) */}
      {showMap && (
        <div className="services-map">
          <div className="map-placeholder">
            <p>{translate('services.map_placeholder')}</p>
            <small>{translate('services.map_coming_soon')}</small>
          </div>
        </div>
      )}
    </div>
  );
};

export default ServiceFinder;
