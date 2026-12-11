package com.medilink.server.modules.privacy.service;

import com.medilink.core.exception.MediLinkBusinessException;
import com.medilink.core.utils.IdUtil;
import com.medilink.server.modules.privacy.entity.MlClinicalRecord;
import com.medilink.server.modules.privacy.mapper.MlClinicalRecordMapper;
import com.medilink.server.modules.privacy.po.ClinicalRecordPO;
import com.medilink.server.modules.user.service.IUserAttributeService;
import com.medilink.server.modules.user.vo.UserAttributeVO;
import java.util.List;
import java.util.stream.Collectors;
import org.apache.commons.lang3.StringUtils;
import org.springframework.dao.DeadlockLoserDataAccessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class ClinicalRecordService {
    private static final String SCHEME = "CPABE_S1";
    private final MlClinicalRecordMapper records;
    private final IUserAttributeService attributes;
    private final TransactionTemplate transaction;

    public ClinicalRecordService(MlClinicalRecordMapper records, IUserAttributeService attributes, PlatformTransactionManager manager) {
        this.records = records;
        this.attributes = attributes;
        this.transaction = new TransactionTemplate(manager);
        this.transaction.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
    }

    public String save(ClinicalRecordPO input, Long userId) {
        // InnoDB 在并发登记同一版本时可能选择一笔事务回滚，重试要从头读取版本。
        for (int attempt = 1; ; attempt++) {
            try {
                Long id = transaction.execute(status -> {
                    List<String> hospitals = attributes.getAttributeByUserId(userId).stream()
                            .filter(a -> "医院".equals(a.getAttributeName())).map(UserAttributeVO::getAttributeId)
                            .map(String::valueOf).distinct().collect(Collectors.toList());
                    if (input.getOp() == ClinicalRecordPO.Operation.INVALIDATE) return invalidate(input, userId, hospitals);
                    return register(input, userId, hospitals);
                });
                return IdUtil.encrypt(id);
            } catch (DeadlockLoserDataAccessException e) {
                if (attempt >= 3) throw e;
            }
        }
    }

    private Long register(ClinicalRecordPO input, Long userId, List<String> hospitals) {
        if (StringUtils.isAnyBlank(input.getPatientNo(), input.getSourceRecordNo(), input.getContentHash()) || input.getVersionNo() == null)
            throw new MediLinkBusinessException("登记报告需要患者号、院内报告号、版本和原件摘要");
        String hospital;
        if (StringUtils.isBlank(input.getHospitalId())) {
            if (hospitals.size() != 1) throw new MediLinkBusinessException("请选择本人已登记的来源医院");
            hospital = hospitals.get(0);
        } else {
            hospital = String.valueOf(IdUtil.decrypt(input.getHospitalId()));
            if (!hospitals.contains(hospital)) throw new MediLinkBusinessException("无权在该医院登记报告");
        }
        MlClinicalRecord draft = new MlClinicalRecord();
        draft.setSchemeType(SCHEME);
        draft.setOwnerUserId(userId);
        draft.setSourceOrgRef(hospital);
        draft.setPatientNo(input.getPatientNo().trim());
        draft.setSourceRecordNo(input.getSourceRecordNo().trim());
        draft.setVersionNo(input.getVersionNo());
        draft.setContentHash(input.getContentHash());
        draft.setSourceObjectRef(StringUtils.trimToNull(input.getSourceObjectRef()));
        records.insertVersion(draft);
        List<MlClinicalRecord> versions = records.lockVersion(draft);
        for (MlClinicalRecord row : versions) {
            if (row.getAvailable() == 0) throw new MediLinkBusinessException("这版报告已作废，请登记更正版本");
            if (!draft.getPatientNo().equals(row.getPatientNo()) || !draft.getContentHash().equals(row.getContentHash()))
                throw new MediLinkBusinessException("患者或原件摘要与已登记版本不一致");
            if (SCHEME.equals(row.getSchemeType())) draft.setId(row.getId());
        }
        return draft.getId();
    }

    private Long invalidate(ClinicalRecordPO input, Long userId, List<String> hospitals) {
        if (StringUtils.isBlank(input.getRecordId())) throw new MediLinkBusinessException("请选择需要作废的报告版本");
        MlClinicalRecord record = records.selectById(IdUtil.decrypt(input.getRecordId()));
        if (record == null || !SCHEME.equals(record.getSchemeType()) || !userId.equals(record.getOwnerUserId())
                || !hospitals.contains(record.getSourceOrgRef())) throw new MediLinkBusinessException("无权作废该报告版本");
        records.invalidateVersion(record);
        return record.getId();
    }
}
