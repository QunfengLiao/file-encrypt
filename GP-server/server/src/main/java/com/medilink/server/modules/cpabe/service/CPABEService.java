package com.medilink.server.modules.cpabe.service;

import com.medilink.server.modules.cpabe.PO.CTFileUploadPO;
import com.medilink.server.modules.cpabe.VO.CPABEPKVO;
import com.medilink.server.modules.cpabe.VO.StrategyVO;
import com.medilink.server.modules.cpabe.context.SecretKeyContext;

import javax.servlet.http.HttpServletResponse;
import java.util.List;

public interface CPABEService {
    CPABEPKVO getPublicKey(HttpServletResponse response);

    void downloadSecretKeyFile(SecretKeyContext context);

    void generateSecretKey(List<String> attributes, Long userId, String password);

    void saveCipher(CTFileUploadPO ctFileUploadPO);

    void getCipher(Long fileId, HttpServletResponse response);

    StrategyVO getStrategy(Long shareId);
}
