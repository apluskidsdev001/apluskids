package lk.apluskids.platform.notification;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import lk.apluskids.platform.common.error.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/** Authenticated AES-256-GCM encryption for runtime SMTP credentials stored in PostgreSQL. */
@Component
public class MailSecretCipher {
    private static final byte[] AAD = "aplus-mail-password-v1".getBytes(StandardCharsets.UTF_8);
    private final byte[] key;
    private final SecureRandom random = new SecureRandom();

    public MailSecretCipher(@Value("${aplus.mail.encryption-key:}") String encoded) {
        byte[] decoded;
        try {
            decoded = encoded == null ? new byte[0] : Base64.getDecoder().decode(encoded.trim());
        } catch (IllegalArgumentException error) {
            decoded = new byte[0];
        }
        this.key = decoded.length == 32 ? decoded : new byte[0];
    }

    public boolean configured() {
        return key.length == 32;
    }

    public String encrypt(String value) {
        requireKey();
        byte[] nonce = new byte[12];
        random.nextBytes(nonce);
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, nonce));
            cipher.updateAAD(AAD);
            byte[] ciphertext = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));
            return "v1." + Base64.getEncoder().encodeToString(nonce) + "." + Base64.getEncoder().encodeToString(ciphertext);
        } catch (GeneralSecurityException error) {
            throw unavailable();
        }
    }

    public String decrypt(String encoded) {
        requireKey();
        try {
            String[] parts = encoded.split("\\.", -1);
            if (parts.length != 3 || !"v1".equals(parts[0])) {
                throw new IllegalArgumentException("Unsupported ciphertext format");
            }
            byte[] nonce = Base64.getDecoder().decode(parts[1]);
            if (nonce.length != 12) {
                throw new IllegalArgumentException("Invalid nonce length");
            }
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, nonce));
            cipher.updateAAD(AAD);
            return new String(cipher.doFinal(Base64.getDecoder().decode(parts[2])), StandardCharsets.UTF_8);
        } catch (GeneralSecurityException | IllegalArgumentException error) {
            throw unavailable();
        }
    }

    private void requireKey() {
        if (!configured()) {
            throw new ApiException(
                HttpStatus.SERVICE_UNAVAILABLE,
                "MAIL_MASTER_KEY_MISSING",
                "Set MAIL_ENCRYPTION_KEY (Base64 of 32 random bytes) in the backend environment before saving an SMTP password."
            );
        }
    }

    private ApiException unavailable() {
        return new ApiException(
            HttpStatus.SERVICE_UNAVAILABLE,
            "MAIL_KEY_UNAVAILABLE",
            "The saved SMTP password could not be accessed. Verify MAIL_ENCRYPTION_KEY or re-enter the SMTP password."
        );
    }
}
