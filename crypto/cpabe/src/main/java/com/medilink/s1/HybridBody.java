package com.medilink.s1;

import java.nio.ByteBuffer;
import java.security.GeneralSecurityException;
import java.util.Arrays;
import javax.crypto.AEADBadTagException;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.miracl.core.RAND;

/** 从 ABE 恢复的群元素派生 256 位密钥，认证加密病历正文。 */
final class HybridBody {
    static final int KEY_BYTES = 32;
    static final int NONCE_BYTES = 12;
    static final int TAG_BYTES = 16;
    static final int OVERHEAD_BYTES = NONCE_BYTES + TAG_BYTES;

    private HybridBody() {}

    private static int plaintextBytes(long bitLength) {
        if (bitLength < 0 || bitLength > 8L * (Integer.MAX_VALUE - OVERHEAD_BYTES)) {
            throw new IllegalArgumentException("Unsupported plaintext bit length");
        }
        return (int) ((bitLength + 7) / 8);
    }

    static boolean hasWireLength(byte[] wire, long bitLength) {
        return wire.length == plaintextBytes(bitLength) + OVERHEAD_BYTES;
    }

    private static int unusedBits(long bitLength) {
        return (int) ((8 - bitLength % 8) % 8);
    }

    private static byte[] sampleBytes(RAND randomness, int length) {
        byte[] output = new byte[length];
        for (int i = 0; i < output.length; i++) {
            output[i] = (byte) randomness.getByte();
        }
        return output;
    }

    private static Cipher gcm(int mode, byte[] key, byte[] nonce, long bitLength)
            throws GeneralSecurityException {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(mode, new SecretKeySpec(key, "AES"), new GCMParameterSpec(8 * TAG_BYTES, nonce));
        cipher.updateAAD(ByteBuffer.allocate(Long.BYTES).putLong(bitLength).array());
        return cipher;
    }

    static byte[] protect(byte[] seed, byte[] plaintext, long bitLength, RAND randomness) {
        if (plaintext.length != plaintextBytes(bitLength)) {
            throw new IllegalArgumentException("Plaintext byte length does not match the bit length");
        }
        byte[] canonical = plaintext.clone();
        if (unusedBits(bitLength) != 0) {
            canonical[canonical.length - 1] &= (byte) (0xff << unusedBits(bitLength));
        }
        byte[] key = CpabePrimitives.mask(seed, KEY_BYTES);
        byte[] nonce = sampleBytes(randomness, NONCE_BYTES);
        try {
            byte[] ciphertextAndTag = gcm(Cipher.ENCRYPT_MODE, key, nonce, bitLength).doFinal(canonical);
            return ByteBuffer.allocate(canonical.length + OVERHEAD_BYTES)
                    .put(nonce).put(ciphertextAndTag).array();
        } catch (GeneralSecurityException failure) {
            throw new IllegalStateException("AES-256-GCM encryption failed", failure);
        } finally {
            Arrays.fill(key, (byte) 0);
        }
    }

    static byte[] open(byte[] seed, byte[] wire, long bitLength) {
        if (!hasWireLength(wire, bitLength)) {
            return null;
        }
        byte[] nonce = Arrays.copyOf(wire, NONCE_BYTES);
        byte[] key = CpabePrimitives.mask(seed, KEY_BYTES);
        try {
            int offset = NONCE_BYTES;
            byte[] plaintext = gcm(Cipher.DECRYPT_MODE, key, nonce, bitLength)
                    .doFinal(wire, offset, wire.length - offset);
            int paddingMask = (1 << unusedBits(bitLength)) - 1;
            if (paddingMask != 0 && (plaintext[plaintext.length - 1] & paddingMask) != 0) {
                return null;
            }
            return plaintext;
        } catch (AEADBadTagException failure) {
            return null;
        } catch (GeneralSecurityException failure) {
            throw new IllegalStateException("AES-256-GCM decryption failed", failure);
        } finally {
            Arrays.fill(key, (byte) 0);
        }
    }
}
