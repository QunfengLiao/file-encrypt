package com.medilink.server.modules.privacy.mapper;

import com.medilink.server.modules.privacy.entity.MlKeyVersion;
import java.util.List;
import org.apache.ibatis.annotations.Param;

public interface MlKeyVersionMapper {
    String lockUser(@Param("userId") long userId);
    List<String> validHospitals(@Param("userId") long userId);
    boolean referencesAttribute(@Param("name") String name, @Param("value") String value,
                                @Param("externalId") String externalId, @Param("id") String id);
    MlKeyVersion latest(@Param("userId") long userId);
    String paramsId();
    void reserve(@Param("v") MlKeyVersion version, @Param("days") int days);
    int expire(@Param("userId") long userId);
    void revoke(@Param("id") long id);
    void revokeDoctor(@Param("userId") long userId);
    void issued(@Param("id") long id);
}
