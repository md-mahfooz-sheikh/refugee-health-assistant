// Client-side encryption utilities (for sensitive data protection)
class EncryptionService {
  constructor() {
    this.algorithm = 'AES-GCM';
    this.keyLength = 256;
  }

  // Generate a random key for encryption
  async generateKey() {
    return await window.crypto.subtle.generateKey(
      {
        name: this.algorithm,
        length: this.keyLength
      },
      true, // extractable
      ['encrypt', 'decrypt']
    );
  }

  // Derive key from password
  async deriveKeyFromPassword(password, salt) {
    const encoder = new TextEncoder();
    const keyMaterial = await window.crypto.subtle.importKey(
      'raw',
      encoder.encode(password),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );

    return await window.crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: salt,
        iterations: 100000,
        hash: 'SHA-256'
      },
      keyMaterial,
      {
        name: this.algorithm,
        length: this.keyLength
      },
      false,
      ['encrypt', 'decrypt']
    );
  }

  // Encrypt data
  async encrypt(data, key) {
    const encoder = new TextEncoder();
    const iv = window.crypto.getRandomValues(new Uint8Array(12)); // 12 bytes for GCM
    
    const encrypted = await window.crypto.subtle.encrypt(
      {
        name: this.algorithm,
        iv: iv
      },
      key,
      encoder.encode(JSON.stringify(data))
    );

    return {
      encrypted: Array.from(new Uint8Array(encrypted)),
      iv: Array.from(iv)
    };
  }

  // Decrypt data
  async decrypt(encryptedData, key) {
    const decrypted = await window.crypto.subtle.decrypt(
      {
        name: this.algorithm,
        iv: new Uint8Array(encryptedData.iv)
      },
      key,
      new Uint8Array(encryptedData.encrypted)
    );

    const decoder = new TextDecoder();
    return JSON.parse(decoder.decode(decrypted));
  }

  // Hash data (for integrity checking)
  async hash(data) {
    const encoder = new TextEncoder();
    const hashBuffer = await window.crypto.subtle.digest(
      'SHA-256',
      encoder.encode(JSON.stringify(data))
    );
    
    return Array.from(new Uint8Array(hashBuffer))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  }

  // Generate random salt
  generateSalt(length = 32) {
    return window.crypto.getRandomValues(new Uint8Array(length));
  }

  // Secure data storage
  async secureStore(key, data, password = null) {
    try {
      let encryptionKey;
      
      if (password) {
        const salt = this.generateSalt();
        encryptionKey = await this.deriveKeyFromPassword(password, salt);
        
        const encrypted = await this.encrypt(data, encryptionKey);
        const storedData = {
          ...encrypted,
          salt: Array.from(salt),
          protected: true
        };
        
        localStorage.setItem(key, JSON.stringify(storedData));
      } else {
        // Store without encryption (for non-sensitive data)
        localStorage.setItem(key, JSON.stringify(data));
      }
      
      return true;
    } catch (error) {
      console.error('Secure storage failed:', error);
      return false;
    }
  }

  // Secure data retrieval
  async secureRetrieve(key, password = null) {
    try {
      const storedData = localStorage.getItem(key);
      if (!storedData) return null;
      
      const parsed = JSON.parse(storedData);
      
      if (parsed.protected && password) {
        const salt = new Uint8Array(parsed.salt);
        const encryptionKey = await this.deriveKeyFromPassword(password, salt);
        
        return await this.decrypt({
          encrypted: parsed.encrypted,
          iv: parsed.iv
        }, encryptionKey);
      } else if (!parsed.protected) {
        return parsed;
      }
      
      return null;
    } catch (error) {
      console.error('Secure retrieval failed:', error);
      return null;
    }
  }

  // Anonymize personal data
  anonymizeData(data) {
    const anonymized = { ...data };
    
    // Remove or hash identifiable information
    if (anonymized.phoneNumber) {
      anonymized.phoneNumber = this.hashString(anonymized.phoneNumber);
    }
    
    if (anonymized.email) {
      anonymized.email = this.hashString(anonymized.email);
    }
    
    if (anonymized.location) {
      // Reduce precision for privacy
      anonymized.location = {
        lat: Math.round(anonymized.location.lat * 100) / 100,
        lng: Math.round(anonymized.location.lng * 100) / 100
      };
    }
    
    // Add anonymization timestamp
    anonymized.anonymizedAt = new Date().toISOString();
    
    return anonymized;
  }

  // Simple string hashing (for client-side use)
  hashString(str) {
    let hash = 0;
    if (str.length === 0) return hash.toString();
    
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    
    return hash.toString(16);
  }

  // Check if Web Crypto API is supported
  isSupported() {
    return window.crypto && window.crypto.subtle;
  }
}

// Create singleton instance
const encryptionService = new EncryptionService();

// Export utilities
export const encryption = {
  // Encrypt sensitive symptom data before storing
  encryptSymptoms: async (symptoms, userKey = null) => {
    if (!encryptionService.isSupported()) {
      console.warn('Encryption not supported, storing as plain text');
      return symptoms;
    }
    
    try {
      if (userKey) {
        const key = await encryptionService.deriveKeyFromPassword(userKey, 
          encryptionService.generateSalt());
        return await encryptionService.encrypt(symptoms, key);
      }
      
      // Use session-based key if no user key provided
      let sessionKey = sessionStorage.getItem('sessionEncryptionKey');
      if (!sessionKey) {
        const key = await encryptionService.generateKey();
        const exported = await window.crypto.subtle.exportKey('jwk', key);
        sessionKey = JSON.stringify(exported);
        sessionStorage.setItem('sessionEncryptionKey', sessionKey);
      }
      
      const key = await window.crypto.subtle.importKey(
        'jwk',
        JSON.parse(sessionKey),
        { name: 'AES-GCM' },
        false,
        ['encrypt', 'decrypt']
      );
      
      return await encryptionService.encrypt(symptoms, key);
    } catch (error) {
      console.error('Symptom encryption failed:', error);
      return symptoms; // Fallback to plain text
    }
  },

  // Decrypt symptoms
  decryptSymptoms: async (encryptedSymptoms, userKey = null) => {
    if (!encryptionService.isSupported() || typeof encryptedSymptoms === 'string') {
      return encryptedSymptoms; // Already plain text
    }
    
    try {
      if (userKey) {
        const key = await encryptionService.deriveKeyFromPassword(userKey,
          new Uint8Array(encryptedSymptoms.salt));
        return await encryptionService.decrypt(encryptedSymptoms, key);
      }
      
      const sessionKey = sessionStorage.getItem('sessionEncryptionKey');
      if (!sessionKey) {
        throw new Error('No session key available');
      }
      
      const key = await window.crypto.subtle.importKey(
        'jwk',
        JSON.parse(sessionKey),
        { name: 'AES-GCM' },
        false,
        ['encrypt', 'decrypt']
      );
      
      return await encryptionService.decrypt(encryptedSymptoms, key);
    } catch (error) {
      console.error('Symptom decryption failed:', error);
      return null;
    }
  },

  // Anonymize case data for analytics
  anonymizeCase: (caseData) => {
    return encryptionService.anonymizeData(caseData);
  },

  // Secure storage wrapper
  secureStore: (key, data, password = null) => {
    return encryptionService.secureStore(key, data, password);
  },

  // Secure retrieval wrapper
  secureRetrieve: (key, password = null) => {
    return encryptionService.secureRetrieve(key, password);
  },

  // Generate hash for data integrity
  generateHash: (data) => {
    return encryptionService.hash(data);
  },

  // Check if encryption is available
  isAvailable: () => {
    return encryptionService.isSupported();
  }
};

export default encryption;
