package com.tlcn.backend.notification;

import com.tlcn.backend.auth.service.LoginTokenService;
import com.tlcn.backend.auth.util.LoginTokenCookie;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.http.server.ServletServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.server.HandshakeInterceptor;

@Component
public class NotificationHandshakeInterceptor implements HandshakeInterceptor {
    static final String TOKEN_ATTRIBUTE = "notificationLoginToken";
    private final LoginTokenService tokens;

    public NotificationHandshakeInterceptor(LoginTokenService tokens) { this.tokens = tokens; }

    @Override
    public boolean beforeHandshake(ServerHttpRequest request, ServerHttpResponse response,
            WebSocketHandler handler, Map<String, Object> attributes) {
        if (request instanceof ServletServerHttpRequest servlet) {
            var token = LoginTokenCookie.read(servlet.getServletRequest());
            if (token.isPresent() && tokens.authenticate(token.get()).isPresent()) {
                attributes.put(TOKEN_ATTRIBUTE, token.get());
                return true;
            }
        }
        response.setStatusCode(HttpStatus.UNAUTHORIZED);
        return false;
    }

    @Override
    public void afterHandshake(ServerHttpRequest request, ServerHttpResponse response,
            WebSocketHandler handler, Exception exception) {}
}
