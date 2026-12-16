package com.medilink.server.modules.privacy.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.medilink.server.modules.privacy.entity.MlClinicalRecord;
import java.util.List;

public interface MlClinicalRecordMapper extends BaseMapper<MlClinicalRecord> {
    void insertVersion(MlClinicalRecord record);
    List<MlClinicalRecord> lockVersion(MlClinicalRecord record);
    void invalidateVersion(MlClinicalRecord record);
}
