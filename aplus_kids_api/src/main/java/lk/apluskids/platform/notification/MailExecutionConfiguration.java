package lk.apluskids.platform.notification;
import org.springframework.context.annotation.*;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
@Configuration
class MailExecutionConfiguration {
 @Bean("notificationExecutor") ThreadPoolTaskExecutor notificationExecutor(){
  var executor=new ThreadPoolTaskExecutor();executor.setCorePoolSize(2);executor.setMaxPoolSize(4);executor.setQueueCapacity(256);
  executor.setThreadNamePrefix("notification-");executor.setWaitForTasksToCompleteOnShutdown(true);executor.setAwaitTerminationSeconds(30);
  executor.setRejectedExecutionHandler(new java.util.concurrent.ThreadPoolExecutor.CallerRunsPolicy());return executor;
 }
}
