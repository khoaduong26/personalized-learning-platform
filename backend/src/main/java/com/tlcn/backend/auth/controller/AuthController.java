package com.tlcn.backend.auth.controller;

import com.tlcn.backend.auth.dto.*;
import com.tlcn.backend.auth.exception.AuthException;
import com.tlcn.backend.auth.service.*;
import com.tlcn.backend.auth.service.serviceImpl.PasswordResetRequests;
import com.tlcn.backend.auth.service.serviceImpl.PasswordResetService;
import com.tlcn.backend.user.entity.Role;
import com.tlcn.backend.user.dto.UserSummary;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.Map;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    public static final String GOOGLE_ROLE = "registrationRole";
    public static final String GOOGLE_FLOW = "googleFlow";
    public static final String GOOGLE_REMEMBER = "googleRemember";
    private final AuthService service;
    private final LoginService login;
    private final LoginTokenService tokens;
    private final PasswordResetRequests resetRequests;
    private final PasswordResetService passwordResets;
    private final ObjectProvider<ClientRegistrationRepository> clients;

    public AuthController(AuthService service, ObjectProvider<ClientRegistrationRepository> clients,
            LoginService login, LoginTokenService tokens,
            PasswordResetRequests resetRequests, PasswordResetService passwordResets) {
        this.service = service;
        this.clients = clients;
        this.login = login;
        this.tokens = tokens;
        this.resetRequests = resetRequests;
        this.passwordResets = passwordResets;
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public RegistrationResponse register(@Valid @RequestBody RegisterRequest request) {
        return service.register(request);
    }

    @PostMapping("/verify-otp")
    public RegistrationResponse verify(@Valid @RequestBody VerifyOtpRequest request) {
        return service.verify(request);
    }

    @PostMapping("/resend-otp")
    public RegistrationResponse resend(@Valid @RequestBody EmailRequest request) {
        return service.resend(request);
    }

    @PostMapping("/forgot-password")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public Map<String, String> forgotPassword(@Valid @RequestBody EmailRequest body, HttpServletRequest request) {
        resetRequests.requestOtp(body.email(), request.getRemoteAddr());
        return Map.of("message", "Nếu email đủ điều kiện, bạn sẽ nhận được mã xác thực.");
    }

    @PostMapping("/verify-reset-otp")
    public ResponseEntity<PasswordResetService.ResetGrant> verifyResetOtp(
            @Valid @RequestBody VerifyOtpRequest body, HttpServletRequest request) {
        resetRequests.limitVerification(request.getRemoteAddr());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(passwordResets.verifyOtp(body));
    }

    @PostMapping("/reset-password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void resetPassword(@Valid @RequestBody ResetPasswordRequest body, HttpServletRequest request) {
        resetRequests.limitVerification(request.getRemoteAddr());
        String email = passwordResets.resetPassword(body);
        resetRequests.notifyPasswordChanged(email);
    }

    @GetMapping("/options")
    public Map<String, Boolean> options() {
        return Map.of("googleEnabled", clients.getIfAvailable() != null);
    }

    @GetMapping("/registration-session")
    public UserSummary registrationSession(@AuthenticationPrincipal UserSummary user) {
        return user;
    }

    @GetMapping("/session")
    public UserSummary currentSession(@AuthenticationPrincipal UserSummary user) { return user; }
    @GetMapping("/csrf")
    public Map<String, String> csrf(org.springframework.security.web.csrf.CsrfToken csrf) {
        return Map.of("token", csrf.getToken(), "headerName", csrf.getHeaderName());
    }

    @PostMapping("/login")
    public UserSummary login(@Valid @RequestBody LoginRequest body, HttpServletRequest request,
            HttpServletResponse response) {
        var user = login.login(body);
        // Revoke an existing login when switching accounts and rotate the CSRF session.
        tokens.logout(request, response);
        tokens.issue(user, body.rememberMe(), response);
        return UserSummary.from(user);
    }

    @GetMapping("/me")
    public UserSummary me(@AuthenticationPrincipal UserSummary user) {
        return user;
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(HttpServletRequest request, HttpServletResponse response) {
        tokens.logout(request, response);
    }

    @GetMapping("/google-login")
    public ResponseEntity<Void> googleLogin(@RequestParam(defaultValue = "false") boolean rememberMe,
            HttpServletRequest request) {
        requireGoogle();
        request.getSession().removeAttribute(GOOGLE_ROLE);
        request.getSession().setAttribute(GOOGLE_FLOW, "login");
        request.getSession().setAttribute(GOOGLE_REMEMBER, rememberMe);
        return googleRedirect();
    }

    @GetMapping("/google")
    public ResponseEntity<Void> google(@RequestParam Role role, HttpServletRequest request) {
        service.requirePublicRole(role);
        requireGoogle();
        request.getSession().setAttribute(GOOGLE_FLOW, "register");
        request.getSession().removeAttribute(GOOGLE_REMEMBER);
        request.getSession().setAttribute(GOOGLE_ROLE, role);
        return googleRedirect();
    }

    private ResponseEntity<Void> googleRedirect() {
        // Keep the browser on the proxy origin so the callback receives the same session cookie.
        return ResponseEntity.status(HttpStatus.FOUND)
                .location(URI.create("/oauth2/authorization/google"))
                .cacheControl(CacheControl.noStore())
                .build();
    }

    private void requireGoogle() {
        if (clients.getIfAvailable() == null) {
            throw new AuthException(HttpStatus.SERVICE_UNAVAILABLE, "GOOGLE_UNAVAILABLE", "Google chưa được cấu hình.");
        }
    }
}
