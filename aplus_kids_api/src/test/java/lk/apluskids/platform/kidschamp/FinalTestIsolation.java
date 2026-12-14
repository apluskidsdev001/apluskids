package lk.apluskids.platform.kidschamp;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.beans.factory.support.*;
import org.springframework.mail.javamail.JavaMailSender;
import org.mockito.Mockito;
@TestConfiguration
public class FinalTestIsolation {
    @Bean static BeanFactoryPostProcessor isolateBackgroundWork(){return factory->{
        var registry=(BeanDefinitionRegistry)factory;
        String scheduling="org.springframework.context.annotation.internalScheduledAnnotationProcessor";
        if(registry.containsBeanDefinition(scheduling))registry.removeBeanDefinition(scheduling);
        for(String name:new String[]{"kidsChampZipProcessingListener","whatsAppCloudDelivery"}) {
            if(registry.containsBeanDefinition(name))registry.removeBeanDefinition(name);
        }
        registry.registerBeanDefinition("kidsChampZipProcessingListener",new RootBeanDefinition(KidsChampZipProcessingListener.class,()->Mockito.mock(KidsChampZipProcessingListener.class)));
        registry.registerBeanDefinition("whatsAppCloudDelivery",new RootBeanDefinition(WhatsAppCloudDelivery.class,()->Mockito.mock(WhatsAppCloudDelivery.class)));
    };}
    @Bean JavaMailSender mailSender(){return Mockito.mock(JavaMailSender.class);}
}
