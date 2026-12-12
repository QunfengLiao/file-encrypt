package com.medilink.server.modules.privacy.mapper;

import com.medilink.server.modules.privacy.entity.MlKeyVersion;
import java.util.List;
import org.apache.ibatis.annotations.Param;

public interface MlKeyVersionMapper {
    String lockUser(@Param("userId") long userId);
    List<String> validHospitals(@Param("userId") long userId);
    MlKeyVersion latest(@Param("userId") long userId);
    String paramsId();
    void reserve(@Param("v") MlKeyVersion version, @Param("days") int days);
    void expire(@Param("userId") long userId);
    void revoke(@Param("id") long id);
    void issued(@Param("id") long id);
}
