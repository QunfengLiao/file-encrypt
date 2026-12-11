package com.medilink.server.modules.cpabe.service.Impl;

import com.medilink.core.exception.MediLinkBusinessException;
import com.medilink.core.utils.IdUtil;
import com.medilink.server.common.config.SystemInitializer;
import com.medilink.server.common.utils.CPABEUtil;
import com.medilink.server.common.utils.HttpUtil;
import com.medilink.server.modules.cpabe.PO.CTFileUploadPO;
import com.medilink.server.modules.cpabe.VO.CPABEPKVO;
import com.medilink.server.modules.cpabe.VO.StrategyVO;
import com.medilink.server.modules.cpabe.context.SecretKeyContext;
import com.medilink.server.modules.cpabe.service.CPABEService;
import com.medilink.server.modules.file.constants.FileConstants;
import com.medilink.server.modules.file.entity.MlFile;
import com.medilink.server.modules.file.entity.MlUserFile;
import com.medilink.server.modules.share.service.IShareService;
import com.medilink.storage.engine.core.StorageEngine;
import com.medilink.storage.engine.core.context.ReadFileContext;
import com.medilink.web.serializer.CPABENode;
import com.medilink.web.serializer.CPABETree;
import it.unisa.dia.gas.jpbc.Pairing;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import javax.servlet.http.HttpServletResponse;
import javax.smartcardio.CommandAPDU;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.io.UnsupportedEncodingException;
import java.util.*;

@Service(value = "CPABEService")
public class CPABEServiceImpl implements CPABEService {
    @Autowired
    private StorageEngine storageEngine;

    @Autowired
    private IShareService shareService;

    /**
     * 获取公钥
     * @param response
     */
    @Override
    public CPABEPKVO getPublicKey(HttpServletResponse response) {
        Properties pkProp = loadPropFromFile(SystemInitializer.DEFAULT_PUBLIC_KAY_FILE_NAME);

        CPABEPKVO cpabePKVO = new CPABEPKVO();
        cpabePKVO.setH(pkProp.getProperty("h"));
        cpabePKVO.setH_1(pkProp.getProperty("H_1"));
        cpabePKVO.setH_2(pkProp.getProperty("H_2"));
        cpabePKVO.setT_1(pkProp.getProperty("T_1"));
        cpabePKVO.setT_2(pkProp.getProperty("T_2"));

        return cpabePKVO;
    }

    /**
     * 下载用户密钥
     * @param context
     */
    @Override
    public void downloadSecretKeyFile(SecretKeyContext context) {
        HttpServletResponse response = context.getResponse();
        String skFileName = CPABEUtil.getSKFileName(context.getUserId());

        addCommonResponseHeader(response, MediaType.APPLICATION_OCTET_STREAM_VALUE);
        addDownloadAttribute(response, skFileName);
        realFile2OutputStream(skFileName, response);
    }

    /**
     * 生成用户密钥
     *
     * @param attributes
     * @param userId
     * @param password
     */
    @Override
    public void generateSecretKey(List<String> attributes, Long userId, String password) {
        String fileName = CPABEUtil.getSKFileName(userId);
        try {
            CPABEUtil.keygen(SystemInitializer.DEFAULT_GROUP_FILE_NAME, attributes, SystemInitializer.DEFAULT_MASTER_KEY_FILE_NAME, fileName);
            CPABEUtil.encrypt(fileName, fileName, password);
        } catch (Exception e) {
            e.printStackTrace();
            throw new MediLinkBusinessException("密钥生成失败");
        }
    }

    @Override
    public void saveCipher(CTFileUploadPO ctFileUploadPO) {
        Long fileId = IdUtil.decrypt(ctFileUploadPO.getOriginalFileId());
        String fileName = CPABEUtil.getCTFileName(fileId);
        doStore(ctFileUploadPO.getFile(), fileName);
    }

    @Override
    public void getCipher(Long shareId, HttpServletResponse response) {
        String fileName = CPABEUtil.getCTFileName(shareId);
        addCommonResponseHeader(response, MediaType.APPLICATION_OCTET_STREAM_VALUE);
        addDownloadAttribute(response, fileName);
        realFile2OutputStream(fileName, response);
    }

    @Override
    public StrategyVO getStrategy(Long shareId) {
        CPABETree tree = shareService.getById(shareId).getShareStrategyTree();
        return assembleStrategy(tree);
    }

    private void doStore(MultipartFile file, String fileName) {
        Properties properties = new Properties();
        try {
            byte[] bytes = file.getBytes(); // 获取文件字节数组
            ByteArrayInputStream inputStream = new ByteArrayInputStream(bytes);
            properties.load(inputStream); // 加载到 Properties
        } catch (IOException e) {
            e.printStackTrace();
            throw new MediLinkBusinessException("保存CT文件失败");
        }
        CPABEUtil.storePropToFileWithoutEncrypt(properties, fileName);
    }

    /**
     * 委托文件存储引擎去读取文件内容并写入到输出流中
     *
     * @param realPath
     * @param response
     */
    private void realFile2OutputStream(String realPath, HttpServletResponse response) {
        try {
            ReadFileContext context = new ReadFileContext();
            context.setRealPath(realPath);
            context.setOutputStream(response.getOutputStream());
            storageEngine.realFile(context);
        } catch (IOException e) {
            e.printStackTrace();
            throw new MediLinkBusinessException("文件下载失败");
        }
    }

    /**
     * 添加公共的文件读取响应头
     *
     * @param response
     * @param contentTypeValue
     */
    private void addCommonResponseHeader(HttpServletResponse response, String contentTypeValue) {
        response.reset();
        HttpUtil.addCorsResponseHeaders(response);
        response.addHeader(FileConstants.CONTENT_TYPE_STR, contentTypeValue);
        response.setContentType(contentTypeValue);
    }

    /**
     * 添加文件下载的属性信息
     *
     * @param response
     * @param fileName
     */
    private void addDownloadAttribute(HttpServletResponse response, String fileName) {
        File file = new File(fileName);
        long fileSize = file.length();

        try {
            response.addHeader(FileConstants.CONTENT_DISPOSITION_STR,
                    FileConstants.CONTENT_DISPOSITION_VALUE_PREFIX_STR + new String(fileName.getBytes(FileConstants.GB2312_STR), FileConstants.IOS_8859_1_STR));
        } catch (UnsupportedEncodingException e) {
            e.printStackTrace();
            throw new MediLinkBusinessException("文件下载失败");
        }
        response.setContentLengthLong(fileSize); // TODO
    }

    private StrategyVO assembleStrategy(CPABETree tree) {
        StrategyVO strategyVO = new StrategyVO();
        strategyVO.setRoot(tree.getRoot());
        List<Object> nodes = new ArrayList<>();

        for (CPABENode node : tree.getNodes()) {
            if (node.isLeaf()) {
                Map<String, String> info = new HashMap<>();
                info.put("att", node.getAtt());
                nodes.add(info);
            } else {
                Map<String, Object> info = new HashMap<>();
                info.put("gate", node.getGate());
                info.put("children", node.getChildren());
                nodes.add(info);
            }
        }

        strategyVO.setNodes(nodes);

        return strategyVO;
    }

    private Properties loadPropFromFile(String fileName) {
        return CPABEUtil.loadPropFromFile(fileName);
    }
}
