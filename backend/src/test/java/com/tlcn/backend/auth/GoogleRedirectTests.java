package com.tlcn.backend.auth;

import com.tlcn.backend.auth.controller.AuthController;
import com.tlcn.backend.auth.service.AuthService;
import com.tlcn.backend.user.entity.Role;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.support.StaticListableBeanFactory;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.mockito.Mockito.mock;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class GoogleRedirectTests {
    @Test
    void bothFlowsKeepAuthorizationOnTheBrowserOrigin() throws Exception {
        var beans = new StaticListableBeanFactory();
        beans.addBean("google", mock(ClientRegistrationRepository.class));
        var controller = new AuthController(mock(AuthService.class),
                beans.getBeanProvider(ClientRegistrationRepository.class), null, null, null, null);
        var mvc = MockMvcBuilders.standaloneSetup(controller).build();

        mvc.perform(get("https://backend.example/api/auth/google").param("role", "STUDENT"))
                .andExpect(status().isFound())
                .andExpect(header().string("Location", "/oauth2/authorization/google"))
                .andExpect(request().sessionAttribute(AuthController.GOOGLE_ROLE, Role.STUDENT))
                .andExpect(request().sessionAttribute(AuthController.GOOGLE_FLOW, "register"));
        mvc.perform(get("https://backend.example/api/auth/google-login").param("rememberMe", "true"))
                .andExpect(status().isFound())
                .andExpect(header().string("Location", "/oauth2/authorization/google"))
                .andExpect(request().sessionAttribute(AuthController.GOOGLE_REMEMBER, true))
                .andExpect(request().sessionAttribute(AuthController.GOOGLE_FLOW, "login"));
    }
}
