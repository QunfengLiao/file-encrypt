package com.medilink.server.modules.privacy.mapper;

import com.medilink.server.modules.privacy.entity.MlAppointmentRequest;
import java.util.List;
import org.apache.ibatis.annotations.Param;

public interface MlAppointmentRequestMapper {
    void insert(MlAppointmentRequest request);
    MlAppointmentRequest lock(@Param("id") long id);
    MlAppointmentRequest byRef(@Param("actor") long actor, @Param("ref") String ref);
    MlAppointmentRequest result(@Param("id") long id);
    List<MlAppointmentRequest> list(@Param("doctor") Long doctor, @Param("hospitals") List<String> hospitals,
                                    @Param("pendingOnly") boolean pendingOnly, @Param("offset") long offset);
    void decide(@Param("id") long id, @Param("actor") long actor, @Param("status") String status,
                @Param("reason") String reason, @Param("keyNo") Long keyNo, @Param("disabled") boolean disabled);
}
