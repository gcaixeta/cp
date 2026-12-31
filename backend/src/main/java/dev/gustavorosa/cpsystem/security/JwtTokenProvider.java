package dev.gustavorosa.cpsystem.security;

import io.jsonwebtoken.*;
import io.jsonwebtoken.security.Keys;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.Optional;

@Component
public class JwtTokenProvider {

    private static final Logger logger = LoggerFactory.getLogger(JwtTokenProvider.class);

    @Value("${jwt.secret}")
    private String jwtSecret;

    @Value("${jwt.expiration-ms}")
    private long jwtExpirationMs;

    /** How long after expiring a token can still be exchanged for a new one. */
    @Value("${jwt.refresh-window-ms}")
    private long jwtRefreshWindowMs;

    private SecretKey getSigningKey() {
        byte[] keyBytes = jwtSecret.getBytes(StandardCharsets.UTF_8);
        return Keys.hmacShaKeyFor(keyBytes);
    }

    public String generateToken(String email) {
        Date now = new Date();
        Date expiryDate = new Date(now.getTime() + jwtExpirationMs);

        return Jwts.builder()
                .subject(email)
                .issuedAt(now)
                .expiration(expiryDate)
                .signWith(getSigningKey())
                .compact();
    }

    /** Session of the client area. It never carries an email, so it can never be taken for the CP's own. */
    public record ClientSession(Long accessId, int version) {
    }

    private static final String CLIENT_ACCESS_CLAIM = "clientAccess";
    private static final String VERSION_CLAIM = "version";

    public String generateClientToken(Long accessId, int version) {
        Date now = new Date();
        return Jwts.builder()
                .claim(CLIENT_ACCESS_CLAIM, accessId)
                .claim(VERSION_CLAIM, version)
                .issuedAt(now)
                .expiration(new Date(now.getTime() + jwtExpirationMs))
                .signWith(getSigningKey())
                .compact();
    }

    /** Empty when the (valid) token is not from the client area. */
    public Optional<ClientSession> getClientSession(String token) {
        return toClientSession(Jwts.parser()
                .verifyWith(getSigningKey())
                .build()
                .parseSignedClaims(token)
                .getPayload());
    }

    public Optional<ClientSession> getClientSessionFromExpiredToken(String token) {
        return refreshableClaims(token).flatMap(this::toClientSession);
    }

    private Optional<ClientSession> toClientSession(Claims claims) {
        Long accessId = claims.get(CLIENT_ACCESS_CLAIM, Long.class);
        Integer version = claims.get(VERSION_CLAIM, Integer.class);
        return accessId == null || version == null
                ? Optional.empty() : Optional.of(new ClientSession(accessId, version));
    }

    public String getEmailFromToken(String token) {
        Claims claims = Jwts.parser()
                .verifyWith(getSigningKey())
                .build()
                .parseSignedClaims(token)
                .getPayload();

        return claims.getSubject();
    }

    public boolean validateToken(String token) {
        try {
            Jwts.parser()
                    .verifyWith(getSigningKey())
                    .build()
                    .parseSignedClaims(token);
            return true;
        } catch (MalformedJwtException ex) {
            logger.error("Invalid JWT token");
        } catch (ExpiredJwtException ex) {
            logger.error("Expired JWT token");
        } catch (UnsupportedJwtException ex) {
            logger.error("Unsupported JWT token");
        } catch (IllegalArgumentException ex) {
            logger.error("JWT claims string is empty");
        }
        return false;
    }

    public String getEmailFromExpiredToken(String token) {
        return refreshableClaims(token).map(Claims::getSubject).orElse(null);
    }

    /** Claims of a genuine token that has expired, but not longer ago than the refresh window. */
    private Optional<Claims> refreshableClaims(String token) {
        try {
            Jwts.parser()
                    .verifyWith(getSigningKey())
                    .build()
                    .parseSignedClaims(token);
        } catch (ExpiredJwtException ex) {
            Date refreshLimit = new Date(ex.getClaims().getExpiration().getTime() + jwtRefreshWindowMs);
            return new Date().before(refreshLimit) ? Optional.of(ex.getClaims()) : Optional.empty();
        } catch (JwtException | IllegalArgumentException ex) {
            logger.warn("Refresh refused: invalid JWT token");
        }
        return Optional.empty();
    }

    public long getExpirationMs() {
        return jwtExpirationMs;
    }
}
