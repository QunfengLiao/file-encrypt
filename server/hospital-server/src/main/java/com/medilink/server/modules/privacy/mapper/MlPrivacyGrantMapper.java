package com.medilink.server.modules.privacy.mapper;

import com.medilink.server.modules.privacy.entity.*;
import org.apache.ibatis.annotations.Param;
import java.util.List;

public interface MlPrivacyGrantMapper {
    MlClinicalRecord lockRecord(long id);

    boolean anyPublished();

    MlPrivacyGrant byCode(String code);
    MlPrivacyGrant readable(@Param("user") long user, @Param("keyNo") long keyNo,
                            @Param("code") String code, @Param("params") String params);

    MlPrivacyGrant byRequest(@Param("owner") long owner, @Param("request") String request);

    MlPrivacyGrant latest(
            @Param("owner") long owner, @Param("record") long record, @Param("fp") String fp);

    List<MlPrivacyGrant> mine(
            @Param("owner") long owner, @Param("before") Long before, @Param("limit") int limit, @Param("query") String query);

    boolean publishedInOrg(String org);

    void reserve(MlPrivacyGrant grant);

    void publish(@Param("id") long id, @Param("hash") String hash);

    void finish(@Param("id") long id, @Param("state") String state);
}
